import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiKey } from "@/lib/apiKeyAuth";
import { handleApiError } from "@/lib/access";
import {
  createGalleryForEvent,
  linkEventToExistingGallery,
  searchGalleriesForDevicePicker,
} from "@/lib/boothleh";

const bodySchema = z.object({
  externalRef: z.string().min(1),
  title: z.string().min(1),
  eventDate: z.string().optional(),
  /// Rattachement manuel (approche hybride, voir cahier des charges BoothLeh 14.4) : quand
  /// l'opérateur BoothLeh choisit explicitement une galerie Pixleh déjà existante (créée à la
  /// main par le studio avant l'événement, ou préparée comme "projet BoothLeh" depuis le
  /// dashboard — voir /api/boothleh/projects et 14.5) plutôt que de laisser BoothLeh en créer
  /// une nouvelle. Doit appartenir au studio de la clé API.
  galleryId: z.string().optional(),
  /// Repris tels quels des champs du vrai formulaire "Nouvelle galerie" du dashboard Pixleh
  /// (voir Gallery.clientId / Gallery.categoryTag, déjà dans le schéma) — uniquement utilisés
  /// à la création d'une nouvelle galerie, ignorés en cas de rattachement à une existante
  /// (on ne modifie jamais les métadonnées d'une galerie qui appartient déjà au studio).
  clientId: z.string().optional(),
  categoryTag: z.string().optional(),
});

/**
 * Intégration BoothLeh (appareil de reconnaissance faciale, voir cahier des charges
 * BoothLeh — remplace Google Drive comme stockage de l'événement).
 *
 * Deux façons d'obtenir la galerie Pixleh d'un événement BoothLeh (approche hybride, voir
 * cahier des charges BoothLeh section 14.4) :
 *  - automatique (par défaut) : pas de `galleryId` dans le body -> on retrouve/crée une
 *    galerie via `externalRef` (= l'id de l'événement côté BoothLeh), exactement comme avant.
 *  - manuelle (override) : `galleryId` fourni -> l'opérateur a choisi une galerie Pixleh
 *    (voir GET ci-dessous pour la recherche) ; on la rattache à cet événement (pose
 *    `externalRef` dessus) SANS toucher à ses sets/photos existants, et on s'assure qu'elle a
 *    un set "BoothLeh" (réutilise celui déjà créé depuis le dashboard — voir 14.5 et
 *    src/lib/boothleh.ts — plutôt que d'en recréer un en double).
 *
 * Dans les deux cas l'appel est idempotent : rappelable sans risque (ex: reprise après
 * coupure réseau pendant l'événement) tant que `externalRef` ne change pas.
 *
 * Authentifié par clé API studio (Authorization: Bearer ..., voir src/lib/apiKeyAuth.ts) :
 * jamais de session NextAuth ici, cette route est appelée serveur à serveur par le backend
 * Python de BoothLeh, pas par un navigateur. La logique métier elle-même vit dans
 * src/lib/boothleh.ts, partagée avec les routes internes du dashboard (/api/boothleh/*).
 */
export async function POST(req: Request) {
  try {
    const { studioId } = await requireApiKey(req);
    const body = await req.json();
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const { externalRef, title, eventDate, galleryId, clientId, categoryTag } = parsed.data;

    if (galleryId) {
      const { gallery, created } = await linkEventToExistingGallery(studioId, {
        galleryId,
        externalRef,
        eventDate,
      });
      return NextResponse.json({ gallery }, { status: created ? 201 : 200 });
    }

    const { gallery, created } = await createGalleryForEvent(studioId, {
      externalRef,
      title,
      eventDate,
      clientId,
      categoryTag,
    });
    return NextResponse.json({ gallery }, { status: created ? 201 : 200 });
  } catch (e) {
    return handleApiError(e);
  }
}

/**
 * Liste/recherche les galeries du studio, pour le sélecteur "Galerie existante" côté
 * BoothLeh (voir maquette BoothLeh-Nouveau-Projet et cahier des charges 14.4 : avec un
 * grand nombre de galeries, un champ de recherche + liste est préférable à une liste de
 * cartes). `hasBoothlehSet` (= externalRef déjà posé) permet à BoothLeh de griser les
 * galeries déjà liées à UN ÉVÉNEMENT, pour éviter d'y lier un second événement en doublon
 * (voir POST ci-dessus) — une galerie avec un projet BoothLeh préparé depuis le dashboard
 * mais sans événement lié reste, elle, sélectionnable ici (voir src/lib/boothleh.ts).
 *
 * Query params : `q` (recherche sur le titre, optionnelle), `limit` (défaut 20, max 50).
 */
export async function GET(req: Request) {
  try {
    const { studioId } = await requireApiKey(req);
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim() || undefined;
    const limitParam = Number(url.searchParams.get("limit"));
    const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 50) : 20;

    const result = await searchGalleriesForDevicePicker(studioId, q, limit);
    return NextResponse.json(result);
  } catch (e) {
    return handleApiError(e);
  }
}
