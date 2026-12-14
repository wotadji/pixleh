import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStudioSession, AccessError, handleApiError } from "@/lib/access";

/** Révoque une clé API (voir POST /api/settings/api-keys) — jamais de suppression physique,
 * pour garder une trace (qui, quand) même après révocation. */
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireStudioSession();
    const key = await prisma.apiKey.findFirst({ where: { id: params.id, studioId: session.user.studioId } });
    if (!key) throw new AccessError("Clé introuvable", 404);
    await prisma.apiKey.update({ where: { id: key.id }, data: { revokedAt: new Date() } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleApiError(e);
  }
}
