import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiKey } from "@/lib/apiKeyAuth";
import { AccessError, handleApiError } from "@/lib/access";
import { getStorage } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * Téléchargement de l'original d'une photo, authentifié par clé API studio (pas par
 * guestKey — voir la route voisine .../guest/[guestKey]/photos/[photoId]/download pour le
 * téléchargement direct invité). Utilisée par le backend BoothLeh lui-même pour synchroniser
 * localement les photos déjà présentes dans le set « BoothLeh » d'une galerie — ex: un
 * studio qui a créé son projet BoothLeh depuis le dashboard Pixleh (voir cahier des charges
 * BoothLeh, section 14.7 — "Lancer la borne") avant que l'événement ne soit lancé, et qui
 * avait déjà des photos dans cette galerie. Sans authentification invité requise ici car
 * l'appelant est le propre serveur BoothLeh du studio (clé API), jamais le navigateur d'un
 * invité.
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
    const buffer = await storage.get(photo.storageKey);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Disposition": `attachment; filename="${photo.filename.replace(/"/g, "")}"`,
        "Cache-Control": "private, no-cache",
      },
    });
  } catch (e) {
    return handleApiError(e);
  }
}
