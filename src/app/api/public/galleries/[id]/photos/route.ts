import { NextResponse } from "next/server";
import { randomUUID, createHash } from "crypto";
import { prisma } from "@/lib/prisma";
import { requireApiKey } from "@/lib/apiKeyAuth";
import { AccessError, handleApiError } from "@/lib/access";
import { getQuotaStatus } from "@/lib/quotas";
import { processAndStoreUpload } from "@/lib/image";
import { rejectPhotoReason } from "@/lib/photoUpload";
import { notifyBoothlehPhotoAdded } from "@/lib/boothlehWebhook";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Upload d'une photo depuis l'appareil BoothLeh vers la galerie Pixleh de l'événement (voir
 * POST /api/public/galleries pour la création de la galerie). Reprend le même pipeline de
 * stockage que l'upload studio classique (src/app/api/galleries/[id]/photos/route.ts :
 * processAndStoreUpload, hash de dédoublonnage, quota), mais authentifié par clé API plutôt
 * que par session, et en acceptant un `guestKey` optionnel dans le formulaire (voir
 * PhotoGuestTag) : l'identifiant opaque du visage reconnu par BoothLeh pour cette photo,
 * permettant ensuite à l'invité de retrouver ses photos via
 * GET /api/public/galleries/[id]/guest/[guestKey]. BoothLeh ne transmet jamais de donnée
 * biométrique ici — la reconnaissance faciale elle-même reste 100% locale à l'appareil,
 * uniquement cet identifiant déjà anonymisé est envoyé.
 *
 * Une seule photo par appel (contrairement à l'upload studio qui accepte un lot) : BoothLeh
 * envoie chaque photo au fil de l'eau dès qu'elle est prise, pas par lot différé.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const { studioId } = await requireApiKey(req);
    const gallery = await prisma.gallery.findFirst({ where: { id: params.id, studioId } });
    if (!gallery) throw new AccessError("Galerie introuvable", 404);

    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "Champ 'file' manquant" }, { status: 400 });
    }
    const guestKey = (formData.get("guestKey") as string | null)?.trim() || null;

    const rejectReason = rejectPhotoReason(file as File);
    if (rejectReason) {
      return NextResponse.json({ error: rejectReason }, { status: 400 });
    }

    const quota = await getQuotaStatus(gallery.studioId);
    const storageLimitBytes = quota.storageLimitGB !== null ? quota.storageLimitGB * 1024 ** 3 : null;

    const buffer = Buffer.from(await (file as File).arrayBuffer());
    if (storageLimitBytes !== null && quota.storageUsedBytes + buffer.length > storageLimitBytes) {
      return NextResponse.json({ error: "quotaExceeded" }, { status: 413 });
    }

    // Dédoublonnage par hash, comme l'upload studio : si la borne a déjà envoyé cette photo
    // (ex: retentative après coupure réseau), on ne la stocke pas deux fois — on se contente
    // d'ajouter le tag invité à la photo existante si un nouveau guestKey est fourni (ex: la
    // même photo matchée à un deuxième invité après coup).
    const hash = createHash("sha256").update(buffer).digest("hex");
    const existingPhoto = await prisma.photo.findFirst({ where: { galleryId: gallery.id, contentHash: hash } });
    if (existingPhoto) {
      if (guestKey) {
        await prisma.photoGuestTag.upsert({
          where: { photoId_guestKey: { photoId: existingPhoto.id, guestKey } },
          update: {},
          create: { photoId: existingPhoto.id, guestKey },
        });
      }
      return NextResponse.json({ photo: existingPhoto, duplicate: true }, { status: 200 });
    }

    const lastPhoto = await prisma.photo.findFirst({
      where: { galleryId: gallery.id },
      orderBy: { position: "desc" },
    });
    const position = (lastPhoto?.position ?? -1) + 1;
    const photoId = randomUUID();

    const processed = await processAndStoreUpload({
      buffer,
      studioId: gallery.studioId,
      galleryId: gallery.id,
      photoId,
      originalFilename: (file as File).name,
    });

    // Set "BoothLeh" dédié (voir POST /api/public/galleries, qui le crée systématiquement —
    // à la création de la galerie OU au rattachement d'une galerie existante) : les photos de
    // l'événement y sont rangées, séparées des autres sets de la galerie (ex: "Portfolio", ou
    // des sets déjà présents si la galerie existait avant l'événement). isBoothlehSet est trop
    // récent pour le Prisma Client généré du sandbox (même limitation que isSocialDefault,
    // voir le commentaire sur ce champ dans schema.prisma), d'où ce $queryRaw. Si jamais ce
    // set manque (galerie créée avant ce chantier) on n'échoue pas l'upload pour autant — la
    // photo est simplement non classée (collectionId: null), comme avant cette fonctionnalité.
    const boothlehSetRows = await prisma.$queryRaw<{ id: string }[]>`
      -- 28/12/2026 : plusieurs sessions BoothLeh peuvent désormais coexister sur une\n      -- même galerie (voir createBoothlehProject) — "position" DESC fait gagner la plus\n      -- récente, celle qu'on veut comme session "active" pour l'attribution des photos.\n      SELECT "id" FROM "Collection" WHERE "galleryId" = ${gallery.id} AND "isBoothlehSet" = true ORDER BY "position" DESC LIMIT 1
    `;
    const boothlehCollectionId = boothlehSetRows[0]?.id ?? null;

    const photo = await prisma.photo.create({
      data: {
        id: photoId,
        galleryId: gallery.id,
        collectionId: boothlehCollectionId,
        filename: (file as File).name,
        storageKey: processed.storageKey,
        thumbKey: processed.thumbKey,
        previewKey: processed.previewKey,
        width: processed.width,
        height: processed.height,
        sizeBytes: processed.sizeBytes,
        contentHash: hash,
        position,
      },
    });

    if (guestKey) {
      await prisma.photoGuestTag.create({ data: { photoId: photo.id, guestKey } });
    }

    // Indexation immédiate côté BoothLeh (reconnaissance faciale), sans attendre un futur
    // clic sur "Lancer la borne" — voir cahier des charges BoothLeh section 14.9. Jamais
    // attendue (pas de `await`) : un échec ne doit jamais ralentir ni faire échouer cet
    // upload, voir docstring de notifyBoothlehPhotoAdded.
    if (boothlehCollectionId) {
      notifyBoothlehPhotoAdded(gallery.id, photo.id);
    }

    if (!gallery.coverPhotoId) {
      await prisma.gallery.update({ where: { id: gallery.id }, data: { coverPhotoId: photo.id } });
    }

    return NextResponse.json({ photo }, { status: 201 });
  } catch (e) {
    return handleApiError(e);
  }
}

/**
 * Liste les photos déjà présentes dans le set « BoothLeh » de cette galerie — utilisée par
 * le backend BoothLeh pour synchroniser localement (télécharger + indexer pour la
 * reconnaissance faciale) les photos qui y étaient déjà avant qu'un événement ne soit lancé
 * depuis la borne (voir cahier des charges BoothLeh, section 14.7 — bouton "Lancer la borne"
 * dans /dashboard/boothleh). Authentifiée par clé API studio, comme le reste de /api/public.
 */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const { studioId } = await requireApiKey(req);
    const gallery = await prisma.gallery.findFirst({ where: { id: params.id, studioId } });
    if (!gallery) throw new AccessError("Galerie introuvable", 404);

    // isBoothlehSet trop récent pour le Prisma Client généré du sandbox, voir le commentaire
    // sur ce champ dans schema.prisma — même workaround $queryRaw que le reste de ce fichier.
    const boothlehSetRows = await prisma.$queryRaw<{ id: string }[]>`
      -- 28/12/2026 : plusieurs sessions BoothLeh peuvent désormais coexister sur une\n      -- même galerie (voir createBoothlehProject) — "position" DESC fait gagner la plus\n      -- récente, celle qu'on veut comme session "active" pour l'attribution des photos.\n      SELECT "id" FROM "Collection" WHERE "galleryId" = ${gallery.id} AND "isBoothlehSet" = true ORDER BY "position" DESC LIMIT 1
    `;
    const collectionId = boothlehSetRows[0]?.id ?? null;
    if (!collectionId) {
      return NextResponse.json({ photos: [] });
    }

    const photos = await prisma.photo.findMany({
      where: { collectionId },
      orderBy: { position: "asc" },
      select: { id: true, filename: true, createdAt: true },
    });

    return NextResponse.json({
      photos: photos.map((p) => ({
        id: p.id,
        filename: p.filename,
        createdAt: p.createdAt,
        downloadUrl: `/api/public/galleries/${gallery.id}/photos/${p.id}/download`,
        // Aperçu léger (~2000px) à utiliser pour l'indexation — voir cahier des charges
        // BoothLeh section 14.9 et la route .../preview ci-contre. downloadUrl (original
        // pleine résolution) reste réservé à l'envoi final des photos retrouvées.
        previewUrl: `/api/public/galleries/${gallery.id}/photos/${p.id}/preview`,
      })),
    });
  } catch (e) {
    return handleApiError(e);
  }
}

