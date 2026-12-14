import { redirect } from "next/navigation";
import { getStudioSession } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { isFeatureLive } from "@/lib/platformFeatures";
import { NewBoothlehProjectForm } from "@/components/studio/NewBoothlehProjectForm";

/**
 * "Nouveau projet" BoothLeh (maquette BoothLeh-Nouveau-Projet, voir cahier des charges
 * BoothLeh 14.1/14.4/14.5) : choix hybride entre une galerie déjà existante (recherche, pour
 * rester utilisable même avec un grand nombre de galeries — voir 14.4, "si le photographe a
 * 122 galeries") et une nouvelle galerie (mêmes champs que /dashboard/galleries/new : Titre,
 * Client, Catégorie/tag).
 */
export default async function NewBoothlehProjectPage() {
  const session = await getStudioSession();
  if (!session) redirect("/login");
  const studioId = session.user.studioId;

  const [boothlehPlanRows, boothlehLive, tagRows] = await Promise.all([
    // Plan.boothlehEnabled trop récent pour le Prisma Client généré du sandbox (même
    // limitation que isSocialDefault/isBoothlehSet, voir schema.prisma) : lu via $queryRaw.
    prisma.$queryRaw<{ boothlehEnabled: boolean }[]>`
      SELECT p."boothlehEnabled" FROM "Studio" s JOIN "Plan" p ON p."id" = s."planId"
      WHERE s."id" = ${studioId}
    `,
    isFeatureLive("boothleh"),
    prisma.gallery.findMany({
      where: { studioId, categoryTag: { not: null } },
      select: { categoryTag: true },
      distinct: ["categoryTag"],
    }),
  ]);

  const hasAccess = Boolean(boothlehPlanRows[0]?.boothlehEnabled) && boothlehLive;
  if (!hasAccess) redirect("/dashboard/boothleh");

  const existingTags = tagRows
    .map((r) => r.categoryTag)
    .filter((tag): tag is string => !!tag && tag.trim().length > 0)
    .sort((a, b) => a.localeCompare(b));

  return <NewBoothlehProjectForm existingTags={existingTags} />;
}
