import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStorage } from "@/lib/storage";
import { applyWatermarkIfNeeded, resolveWatermarkText } from "@/lib/image";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * Sert l'aperçu web (watermarké si activé, voir Gallery.showWatermark) d'une photo d'invité
 * BoothLeh — même pipeline que /api/files/[...path] (filigrane composité à la volée) mais
 * avec son propre contrôle d'accès : la photo doit être taguée pour CE guestKey dans CETTE
 * galerie (voir PhotoGuestTag), pas de session/cookie requis. L'original HD n'est jamais
 * servi ici, voir la route .../download à côté (soumise à Gallery.allowGuestDownload).
 */
export async function GET(
  req: Request,
  { params }: { params: { id: string; guestKey: string; photoId: string } }
) {
  const tag = await prisma.photoGuestTag.findUnique({
    where: { photoId_guestKey: { photoId: params.photoId, guestKey: params.guestKey } },
    include: { photo: { include: { gallery: { include: { studio: true } } } } },
  });
  if (!tag || tag.photo.galleryId !== params.id) {
    return NextResponse.json({ error: "Photo introuvable" }, { status: 404 });
  }
  const { photo } = tag;
  const { gallery } = photo;

  if (!photo.previewKey) {
    return NextResponse.json({ error: "Variante indisponible" }, { status: 404 });
  }

  const watermarkText = resolveWatermarkText(gallery.showWatermark, gallery.studio);
  const etag = `"${photo.updatedAt.getTime()}-guestpreview-${watermarkText ? "wm" : "raw"}"`;
  if (req.headers.get("if-none-match") === etag) {
    return new NextResponse(null, { status: 304, headers: { "Cache-Control": "private, no-cache", ETag: etag } });
  }

  try {
    const storage = getStorage();
    let buffer = await storage.get(photo.previewKey);
    buffer = await applyWatermarkIfNeeded(buffer, watermarkText);
    return new NextResponse(new Uint8Array(buffer), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-cache", ETag: etag },
    });
  } catch {
    return NextResponse.json({ error: "Fichier introuvable sur le stockage" }, { status: 404 });
  }
}
