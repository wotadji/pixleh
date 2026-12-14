import { NextResponse } from "next/server";
import { requireStudioSession, handleApiError } from "@/lib/access";
import { archiveBoothlehProject, requireBoothlehAccess } from "@/lib/boothleh";

/** "Archiver" un projet (maquette BoothLeh-Projets, 14.1) — voir docstring de
 * archiveBoothlehProject dans src/lib/boothleh.ts : ne supprime rien, retire juste
 * l'étiquette BoothLeh du set, qui redevient un set normal avec ses photos intactes. */
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireStudioSession();
    await requireBoothlehAccess(session.user.studioId);
    await archiveBoothlehProject(session.user.studioId, params.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleApiError(e);
  }
}
