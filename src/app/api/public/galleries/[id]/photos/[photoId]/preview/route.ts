import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiKey } from "@/lib/apiKeyAuth";
import { AccessError, handleApiError } from "@/lib/access";
import { getStorage } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * Téléchargement de l'APERÇU WEB (~2000px, voir Photo.previewKey / processAndStoreUpload
 * dans src/lib/image.ts) d'une photo, authentifié par clé API studio — jumeau allégé de la
 * route voisine .../download (qui sert l'original pleine résolution).
 *
 * Utilisé par le backend BoothLeh pour l'INDEXATION (reconnaissance faciale) plutôt que le
 * téléchargement de l'original : la détection de visage redimensionne de toute façon à
 * 1600px avant analyse (voir _load_for_detection dans face_index.py, cahier des charges
 * BoothLeh 14.8), donc télécharger l'original complet pour ça est un gaspillage de bande
 * passante — significatif dès qu'un événement dépasse quelques centaines de photos (voir
 * cahier des charges BoothLeh section 14.9). L'original n'est téléchargé par BoothLeh qu'à
 * la demande, pour les quelques photos effectivement retrouvées par un invité, au moment de
 * l'envoi (voir PixlehClient.download_original côté BoothLeh).
 *
 * Repli sur l'original (storageKey) si previewKey est absent (photo historique uploadée
 * avant l'introduction de ce champ) : ne doit jamais faire échouer l'indexation.
 */
export async function GET(
  req: Request,
  { params }: { params: { id: string; photoId: string } }
) {
  try {
    const { studioId } = await requireApiKey(req);
    const photo = await prisma.photo.findFirst({
      where: { id: params.photoId, galleryId: params.id, gallery: { studioId } },
    });
    if (!photo) throw new AccessError("Photo introuvable", 404);

    const storage = getStorage();
    const buffer = await storage.get(photo.previewKey || photo.storageKey);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, no-cache",
      },
    });
  } catch (e) {
    return handleApiError(e);
  }
}
