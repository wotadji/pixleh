import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStudioSession, handleApiError } from "@/lib/access";
import { createBoothlehProject, listBoothlehProjects, requireBoothlehAccess } from "@/lib/boothleh";

/**
 * Routes internes du module BoothLeh pour le dashboard Pixleh ("Mes projets BoothLeh",
 * voir claude/cahier-des-charges-boothleh.md 14.1/14.5) — authentifiées par la session
 * NextAuth du studio, PAS par clé API (distinct de /api/public/galleries, utilisée par la
 * borne elle-même). La logique métier vit dans src/lib/boothleh.ts.
 *
 * requireBoothlehAccess (13/12/2026, audit sécurité Cloudflare finding #7) : la page
 * /dashboard/boothleh affiche son propre écran d'upsell quand le plan n'inclut pas
 * BoothLeh, donc l'utilisateur normal ne voit jamais la 403 ci-dessous — mais l'API
 * elle-même doit refuser l'accès direct (devtools, script) à un studio non éligible.
 */
export async function GET() {
  try {
    const session = await requireStudioSession();
    await requireBoothlehAccess(session.user.studioId);
    const projects = await listBoothlehProjects(session.user.studioId);
    return NextResponse.json({ projects });
  } catch (e) {
    return handleApiError(e);
  }
}

// Limites de longueur (13/12/2026, audit sécurité Cloudflare finding #10) : aucun de ces
// champs n'en avait, ouvrant un risque de résistance/stockage disproportionné (un titre de
// plusieurs Mo, par exemple) pour un simple formulaire de création de projet. Les ids (cuid)
// font ~25 caractères en pratique ; 100 laisse une marge large sans rouvrir le problème.
const bodySchema = z.object({
  galleryId: z.string().max(100).optional(),
  title: z.string().max(200).optional(),
  clientId: z.string().max(100).optional(),
  categoryTag: z.string().max(200).optional(),
  projectName: z.string().max(200).optional(),
  // Photo de couverture choisie dans la galerie (onglet "Galerie existante" seulement,
  // maquette BoothLeh-Nouveau-Projet, cahier des charges BoothLeh 14.10).
  coverPhotoId: z.string().max(100).optional(),
});

export async function POST(req: Request) {
  try {
    const session = await requireStudioSession();
    await requireBoothlehAccess(session.user.studioId);
    const body = await req.json();
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const result = await createBoothlehProject(session.user.studioId, parsed.data);
    // Bug signalé par Adriel (28/12/2026) : la liste /dashboard/boothleh (Server Component,
    // voir listBoothlehProjects) ne montrait pas le projet qui venait d'être créé tant qu'un
    // rechargement manuel du navigateur n'était pas fait. router.refresh() côté client
    // (NewBoothlehProjectForm.tsx) ne suffisait pas de façon fiable : il revalide la page
    // COURANTE (/dashboard/boothleh/new), pas la page de destination vers laquelle on
    // navigue juste après avec router.push(). revalidatePath, lui, invalide explicitement
    // le cache serveur de "/dashboard/boothleh" elle-même : le prochain rendu (quel que
    // soit le timing du push côté client) revoit forcément les données à jour.
    revalidatePath("/dashboard/boothleh");
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return handleApiError(e);
  }
}
