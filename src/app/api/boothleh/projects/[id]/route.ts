import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStudioSession, handleApiError } from "@/lib/access";
import { renameBoothlehProject, requireBoothlehAccess } from "@/lib/boothleh";

/**
 * [id] = l'id du Collection "BoothLeh" (pas celui de la Gallery), voir listBoothlehProjects
 * dans src/lib/boothleh.ts — "Modifier" sur une carte de /dashboard/boothleh (maquette
 * BoothLeh-Projets, 14.1). "Archiver" est une route séparée, voir ./archive/route.ts.
 */
// max(200) (13/12/2026, audit sécurité Cloudflare finding #10) : voir la même limite sur
// POST /api/boothleh/projects.
const patchSchema = z.object({
  projectName: z.string().min(1).max(200),
});

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireStudioSession();
    await requireBoothlehAccess(session.user.studioId);
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    await renameBoothlehProject(session.user.studioId, params.id, parsed.data.projectName);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleApiError(e);
  }
}
