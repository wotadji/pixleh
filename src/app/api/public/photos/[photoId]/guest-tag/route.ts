import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiKey } from "@/lib/apiKeyAuth";
import { AccessError, handleApiError } from "@/lib/access";

const bodySchema = z.object({ guestKey: z.string().min(1), confidence: z.number().optional() });

/**
 * Tague une photo déjà uploadée (voir POST /api/public/galleries/[id]/photos) avec
 * l'identité d'un invité reconnu par BoothLeh — appelé au moment du SCAN à la borne
 * (quand un invité se présente), pas à l'upload initial : la photo a déjà été envoyée par
 * l'opérateur bien avant qu'un invité ne vienne la réclamer, pas besoin de renvoyer les
 * octets de l'image pour ne faire que la taguer. Voir PhotoGuestTag.
 */
export async function POST(req: Request, { params }: { params: { photoId: string } }) {
  try {
    const { studioId } = await requireApiKey(req);
    const body = await req.json();
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const photo = await prisma.photo.findUnique({
      where: { id: params.photoId },
      include: { gallery: { select: { studioId: true } } },
    });
    if (!photo || photo.gallery.studioId !== studioId) {
      throw new AccessError("Photo introuvable", 404);
    }

    const tag = await prisma.photoGuestTag.upsert({
      where: { photoId_guestKey: { photoId: photo.id, guestKey: parsed.data.guestKey } },
      update: { confidence: parsed.data.confidence },
      create: { photoId: photo.id, guestKey: parsed.data.guestKey, confidence: parsed.data.confidence },
    });

    return NextResponse.json({ tag }, { status: 201 });
  } catch (e) {
    return handleApiError(e);
  }
}
