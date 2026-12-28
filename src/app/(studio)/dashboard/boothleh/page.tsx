import Link from "next/link";
import { getStudioSession } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { isFeatureLive } from "@/lib/platformFeatures";
import { listBoothlehProjects } from "@/lib/boothleh";
import { signLaunchParams } from "@/lib/boothlehAuth";
import { BoothlehProjectsList } from "@/components/studio/BoothlehProjectsList";

/**
 * "Mes projets BoothLeh" (maquette BoothLeh-Projets, voir cahier des charges BoothLeh
 * 14.1/14.5) — liste séparée des galeries Pixleh classiques : un projet = une galerie qui a
 * un set "BoothLeh" (voir src/lib/boothleh.ts). Accessible seulement si le plan du studio
 * inclut BoothLeh (Plan.boothlehEnabled) ET que la fonctionnalité est activée côté plateforme
 * (/admin/features, clé "boothleh") — sinon un écran d'activation/upsell s'affiche à la
 * place, plutôt qu'une page cassée ou une 404.
 */
export default async function BoothlehProjectsPage() {
  const session = await getStudioSession();
  const studioId = session!.user.studioId;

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

  if (!hasAccess) {
    return (
      <div className="max-w-lg rounded-2xl border border-amber-200 bg-amber-50 p-6">
        <h1 className="font-serif text-xl font-semibold text-gray-900">Débloquez BoothLeh</h1>
        <p className="mt-2 text-sm text-gray-700">
          BoothLeh est la borne de retrouvailles photo par reconnaissance faciale, incluse à
          partir du plan <strong>Plus</strong>. Connectez une borne à vos événements et laissez
          vos invités retrouver leurs photos en se scannant, sans tri manuel.
        </p>
        <Link
          href="/dashboard/billing"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          Voir les forfaits
        </Link>
      </div>
    );
  }

  const projectsRaw = await listBoothlehProjects(studioId);
  // Les Server Components peuvent sérialiser un Date vers un Client Component, mais on le
  // convertit explicitement en ISO pour que BoothlehProjectsList (affichage + tri côté
  // client) n'ait pas à gérer deux formats selon la provenance des données.
  // launchParams (12/12/2026, voir src/lib/boothlehAuth.ts) : signé ICI, côté serveur, où
  // BOOTHLEH_SHARED_SECRET est accessible — BoothlehProjectsList est un Client Component et
  // ne doit jamais voir ce secret.
  const projects = projectsRaw.map((p) => ({
    ...p,
    createdAt: p.createdAt.toISOString(),
    launchParams: signLaunchParams(p.galleryId),
  }));

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-2xl font-semibold text-gray-900">Mes projets BoothLeh</h1>
        <div className="flex items-center gap-2">
          {/* Réglages globaux (compte Pixleh + pairing agent caméra), demandé par Adriel le
              28/12/2026 pour rester dans l'écosystème Pixleh — voir
              /dashboard/boothleh/reglages. */}
          <Link
            href="/dashboard/boothleh/reglages"
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            ⚙️ Réglages
          </Link>
          <Link
            href="/dashboard/boothleh/new"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            + Nouveau projet
          </Link>
        </div>
      </div>
      <p className="mt-1 text-sm text-gray-500">
        Chaque projet correspond à un set « BoothLeh » dans une de vos galeries — c'est lui qui
        reçoit les photos de la borne et le compteur de scans/envois.
      </p>
      <div className="mt-6">
        <BoothlehProjectsList initialProjects={projects} />
      </div>
    </div>
  );
}
