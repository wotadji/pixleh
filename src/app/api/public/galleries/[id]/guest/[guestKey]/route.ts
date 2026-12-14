import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, AccessError } from "@/lib/access";

/**
 * Liste les photos d'un invité reconnu par BoothLeh (voir PhotoGuestTag) pour l'écran
 * "Résultats" de la borne — appelée directement depuis la page web que BoothLeh ouvre pour
 * l'invité (QR code / lien envoyé par email), PAS depuis l'appareil lui-même.
 *
 * Volontairement SANS authentification par clé API : `guestKey` joue le même rôle de secret
 * non-devinable que `Gallery.guestSlug` pour le lien invité classique (voir checkGuestAccess
 * dans src/lib/access.ts) — un identifiant opaque généré par BoothLeh, jamais énuméré nulle
 * part côté public. Combiné à l'id de galerie, il est impossible à deviner par force brute
 * dans un délai raisonnable.
 */
export async function GET(req: Request, { params }: { params: { id: string; guestKey: string } }) {
  try {
    const gallery = await prisma.gallery.findUnique({ where: { id: params.id } });
    if (!gallery) throw new AccessError("Galerie introuvable", 404);

    const tags = await prisma.photoGuestTag.findMany({
      where: { guestKey: params.guestKey, photo: { galleryId: gallery.id } },
      include: { photo: true },
      orderBy: { createdAt: "asc" },
    });

    // URLs absolues (pas de chemin relatif) : cette réponse est relayée telle quelle par le
    // backend BoothLeh à la page de l'invité (voir frontend/mes-photos.html), qui n'est PAS
    // servie depuis ce domaine — un chemin relatif se résoudrait alors contre le domaine de
    // BoothLeh au lieu de pixleh.com.
    const origin = new URL(req.url).origin;
    const photos = tags.map(({ photo }) => ({
      id: photo.id,
      filename: photo.filename,
      createdAt: photo.createdAt,
      previewUrl: `${origin}/api/public/galleries/${gallery.id}/guest/${params.guestKey}/photos/${photo.id}/preview`,
      downloadUrl: gallery.allowGuestDownload
        ? `${origin}/api/public/galleries/${gallery.id}/guest/${params.guestKey}/photos/${photo.id}/download`
        : null,
    }));

    return NextResponse.json({
      gallery: { id: gallery.id, title: gallery.title, slug: gallery.slug },
      photos,
    });
  } catch (e) {
    return handleApiError(e);
  }
}
