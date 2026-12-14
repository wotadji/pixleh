import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStudioSession, handleApiError } from "@/lib/access";
import { generateApiKey } from "@/lib/apiKeyAuth";

/**
 * Gestion des clés API du studio (intégration BoothLeh, voir src/lib/apiKeyAuth.ts et
 * /api/public/galleries) — réservé au dashboard, authentifié par session NextAuth normale
 * comme le reste de /api/settings/*, pas par clé API (on ne peut pas créer une clé API avec
 * une clé API).
 */
export async function GET() {
  try {
    const session = await requireStudioSession();
    const keys = await prisma.apiKey.findMany({
      where: { studioId: session.user.studioId },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, keyPrefix: true, createdAt: true, lastUsedAt: true, revokedAt: true },
    });
    return NextResponse.json({ keys });
  } catch (e) {
    return handleApiError(e);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireStudioSession();
    const body = await req.json().catch(() => ({}));
    const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : "Clé API";

    const { plain, prefix, hash } = generateApiKey();
    const apiKey = await prisma.apiKey.create({
      data: { studioId: session.user.studioId, name, keyPrefix: prefix, keyHash: hash },
    });

    // La clé en clair n'est renvoyée qu'ICI, une seule fois — jamais stockée ni
    // re-consultable ensuite (voir GET ci-dessus, qui n'expose que keyPrefix).
    return NextResponse.json(
      { apiKey: { id: apiKey.id, name: apiKey.name, createdAt: apiKey.createdAt }, plainKey: plain },
      { status: 201 }
    );
  } catch (e) {
    return handleApiError(e);
  }
}
