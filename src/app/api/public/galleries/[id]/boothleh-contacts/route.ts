import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { requireApiKey } from "@/lib/apiKeyAuth";
import { AccessError, handleApiError } from "@/lib/access";

export const runtime = "nodejs";

/**
 * Reçoit un contact invité collecté par une borne BoothLeh (email, téléphone, nom de
 * l'événement BoothLeh) — voir modèle BoothlehContact dans schema.prisma et demande Adriel
 * du 29/12/2026 : "il faut qu'on stocke dans la base de données [...] l'email, le
 * téléphone et le nom de l'événement". Appelée par backend/main.py (BoothLeh) via
 * PixlehClient.push_contact, juste après l'envoi réussi des photos à l'invité — même clé
 * API (Authorization: Bearer ...) et même style d'authentification que le reste de
 * /api/public/galleries/[id]/*, voir requireApiKey.
 *
 * Best-effort côté appelant (BoothLeh garde son propre journal JSONL local en repli, voir
 * contacts.jsonl/_log_contact) : une erreur ici ne doit jamais faire échouer l'envoi des
 * photos à l'invité, donc on renvoie des codes HTTP normaux (400/404) plutôt que de risquer
 * une exception non gérée, et BoothLeh ignore la réponse en cas d'échec.
 *
 * $executeRaw plutôt que l'API Prisma typée : modèle trop récent pour le Prisma Client
 * généré du sandbox (même limitation que GalleryPreset, voir schema.prisma) — Adriel doit
 * lancer `prisma generate && prisma db push` localement avant que cette table soit
 * utilisable en production.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const { studioId } = await requireApiKey(req);
    const gallery = await prisma.gallery.findFirst({
      where: { id: params.id, studioId },
      select: { id: true },
    });
    if (!gallery) throw new AccessError("Galerie introuvable", 404);

    const body = await req.json();
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const eventName = typeof body.eventName === "string" ? body.eventName.trim() : "";
    if (!email || !eventName) {
      return NextResponse.json({ error: "Champs 'email' et 'eventName' requis" }, { status: 400 });
    }

    const id = randomUUID();
    await prisma.$executeRaw`
      INSERT INTO "BoothlehContact" ("id", "galleryId", "eventName", "email", "phone", "createdAt")
      VALUES (${id}, ${gallery.id}, ${eventName}, ${email}, ${phone || null}, NOW())
    `;

    return NextResponse.json({ id }, { status: 201 });
  } catch (e) {
    return handleApiError(e);
  }
}
