import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStudioSession, AccessError, handleApiError } from "@/lib/access";
import { requireBoothlehAccess } from "@/lib/boothleh";

/**
 * Liste les photos d'une galerie du studio connecté, pour le sélecteur "Photo de couverture
 * du projet" de l'onglet "Galerie existante" de /dashboard/boothleh/new (maquette
 * BoothLeh-Nouveau-Projet, voir cahier des charges BoothLeh 14.1/14.4) — ce bouton existait
 * dans la maquette mais avait été oublié à l'implémentation (14.10). Session Pixleh, pas clé
 * API (distinct de GET /api/public/galleries/[id]/photos, utilisé par la borne elle-même).
 *
 * Réutilise la route existante /api/files/studios/{studioId}/galleries/{galleryId}/{photoId}/
 * thumb.jpg (déjà accessible au studio propriétaire via checkGalleryOrGuestAccess) plutôt que
 * d'en créer une nouvelle : aucune donnée d'image ne transite ici, seulement des URLs.
 */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireStudioSession();
    await requireBoothlehAccess(session.user.studioId);
    const gallery = await prisma.gallery.findFirst({
      where: { id: params.id, studioId: session.user.studioId },
      select: { id: true, coverPhotoId: true },
    });
    if (!gallery) throw new AccessError("Galerie introuvable", 404);

    const url = new URL(req.url);
    const limitParam = Number(url.searchParams.get("limit"));
    const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 100) : 40;

    const [photos, total] = await Promise.all([
      prisma.photo.findMany({
        where: { galleryId: gallery.id },
        orderBy: { position: "asc" },
        take: limit,
        select: { id: true, updatedAt: true, thumbKey: true },
      }),
      prisma.photo.count({ where: { galleryId: gallery.id } }),
    ]);

    return NextResponse.json({
      coverPhotoId: gallery.coverPhotoId,
      total,
      photos: photos
        .filter((p) => p.thumbKey)
        .map((p) => ({
          id: p.id,
          thumbUrl: `/api/files/studios/${session.user.studioId}/galleries/${gallery.id}/${p.id}/thumb.jpg?v=${p.updatedAt.getTime()}`,
        })),
    });
  } catch (e) {
    return handleApiError(e);
  }
}
