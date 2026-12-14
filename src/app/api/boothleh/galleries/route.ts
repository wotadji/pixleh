import { NextResponse } from "next/server";
import { requireStudioSession, handleApiError } from "@/lib/access";
import { searchGalleriesForDashboardPicker, requireBoothlehAccess } from "@/lib/boothleh";

/**
 * Recherche de galeries pour l'onglet "Galerie existante" de /dashboard/boothleh/new
 * (maquette BoothLeh-Nouveau-Projet, 14.4) — session Pixleh, distinct de GET /api/public/
 * galleries (clé API, utilisé par la borne). `hasBoothlehProject` grise ici les galeries qui
 * ont déjà un set BoothLeh (voir src/lib/boothleh.ts pour la différence avec `hasBoothlehSet`
 * côté borne).
 */
export async function GET(req: Request) {
  try {
    const session = await requireStudioSession();
    await requireBoothlehAccess(session.user.studioId);
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim() || undefined;
    const limitParam = Number(url.searchParams.get("limit"));
    const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 50) : 20;

    const result = await searchGalleriesForDashboardPicker(session.user.studioId, q, limit);
    return NextResponse.json(result);
  } catch (e) {
    return handleApiError(e);
  }
}
