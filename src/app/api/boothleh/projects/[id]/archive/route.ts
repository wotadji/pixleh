import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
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
    // Même raison que dans POST /api/boothleh/projects (28/12/2026) : revalider
    // explicitement côté serveur plutôt que de compter sur le routeur client.
    revalidatePath("/dashboard/boothleh");
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleApiError(e);
  }
}
