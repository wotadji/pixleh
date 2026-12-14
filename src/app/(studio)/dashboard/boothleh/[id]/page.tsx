import { notFound, redirect } from "next/navigation";
import { getStudioSession } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { isFeatureLive } from "@/lib/platformFeatures";
import { getBoothlehProjectByCollectionId } from "@/lib/boothleh";
import { signLaunchParams } from "@/lib/boothlehAuth";
import { BoothlehOperatorSettings } from "@/components/studio/BoothlehOperatorSettings";

/**
 * "Réglages opérateur" d'UN projet BoothLeh précis (cahier des charges BoothLeh 14.22).
 *
 * Avant cette page, le bouton "Réglages opérateur" de /dashboard/boothleh redirigeait la
 * fenêtre entière vers /boothleh/launch-operateur (14.19), ce qui faisait quitter tout
 * l'habillage Pixleh (sidebar, en-tête, fil d'Ariane) même sans ouvrir de nouvel onglet
 * (14.21) — signalé par Adriel : "on n'a plus l'environnement de pixeler [...] je ne sens
 * pas qu'on est dans boutelé [...] mais je veux qu'on reste dans l'écosystème pixelé".
 *
 * Cette page reste une page Next.js normale du dashboard studio (donc habillée par
 * dashboard/layout.tsx comme toute autre page — sidebar, en-tête, fil d'Ariane) ; seul le
 * CONTENU (les 3 cartes Envoi/Cadre/Retouche) vient de BoothLeh, via un iframe pointant vers
 * /boothleh/launch-operateur dans BoothlehOperatorSettings — on conserve ainsi tel quel tout
 * le travail de design/logique déjà fait côté BoothLeh (14.16-14.20), sans risque de
 * régression, au prix d'un rendu en iframe plutôt qu'un portage React natif complet
 * (compromis choisi explicitement avec Adriel).
 */
export default async function BoothlehProjectSettingsPage({ params }: { params: { id: string } }) {
  const session = await getStudioSession();
  if (!session) redirect("/login");
  const studioId = session.user.studioId;

  const [boothlehPlanRows, boothlehLive] = await Promise.all([
    // Plan.boothlehEnabled trop récent pour le Prisma Client généré du sandbox (même
    // limitation que isSocialDefault/isBoothlehSet, voir schema.prisma) : lu via $queryRaw.
    prisma.$queryRaw<{ boothlehEnabled: boolean }[]>`
      SELECT p."boothlehEnabled" FROM "Studio" s JOIN "Plan" p ON p."id" = s."planId"
      WHERE s."id" = ${studioId}
    `,
    isFeatureLive("boothleh"),
  ]);
  const hasAccess = Boolean(boothlehPlanRows[0]?.boothlehEnabled) && boothlehLive;
  if (!hasAccess) redirect("/dashboard/boothleh");

  const project = await getBoothlehProjectByCollectionId(studioId, params.id);
  if (!project) notFound();

  // Nom du studio connecté (cahier des charges BoothLeh 14.23) : transmis à l'iframe pour
  // que l'aperçu de l'e-mail affiche "Envoyé par <vrai nom du studio> via BoothLeh" plutôt
  // qu'un texte générique "votre studio" — Studio.name est un champ simple (pas besoin du
  // contournement $queryRaw utilisé ailleurs pour les champs trop récents du schéma).
  const studio = await prisma.studio.findUnique({ where: { id: studioId }, select: { name: true } });

  // launchParams (12/12/2026, voir src/lib/boothlehAuth.ts) : signé ICI, côté serveur, où
  // BOOTHLEH_SHARED_SECRET est accessible — BoothlehOperatorSettings est un Client Component
  // et ne doit jamais voir ce secret.
  const launchParams = signLaunchParams(project.galleryId);

  return (
    <BoothlehOperatorSettings project={project} studioName={studio?.name ?? ""} launchParams={launchParams} />
  );
}
