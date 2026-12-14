import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStorage } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * Sert l'original HD d'une photo d'invité BoothLeh, uniquement si la galerie autorise le
 * téléchargement invité (Gallery.allowGuestDownload — distinct de allowDownload, qui
 * gouverne le lien client). Même contrôle d'accès que la route preview à côté (PhotoGuestTag),
 * pas de session/cookie requis.
 */
export async function GET(
  _req: Request,
  { params }: { params: { id: string; guestKey: string; photoId: string } }
) {
  const tag = await prisma.photoGuestTag.findUnique({
    where: { photoId_guestKey: { photoId: params.photoId, guestKey: params.guestKey } },
    include: { photo: { include: { gallery: true } } },
  });
  if (!tag || tag.photo.galleryId !== params.id) {
    return NextResponse.json({ error: "Photo introuvable" }, { status: 404 });
  }
  const { photo } = tag;
  if (!photo.gallery.allowGuestDownload) {
    return NextResponse.json({ error: "Téléchargement non autorisé pour cette galerie" }, { status: 403 });
  }

  try {
    const storage = getStorage();
    const buffer = await storage.get(photo.storageKey);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Disposition": `attachment; filename="${photo.filename.replace(/"/g, "")}"`,
        "Cache-Control": "private, no-cache",
      },
    });
  } catch {
    return NextResponse.json({ error: "Fichier introuvable sur le stockage" }, { status: 404 });
  }
}
