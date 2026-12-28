import { redirect } from "next/navigation";
import { getStudioSession } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { isFeatureLive } from "@/lib/platformFeatures";
import { BoothlehGlobalSettings } from "@/components/studio/BoothlehGlobalSettings";

/**
 * Réglages BoothLeh globaux (compte Pixleh + pairing agent caméra), demandés par Adriel le
 * 28/12/2026 pour rester dans l'écosystème Pixleh plutôt que d'ouvrir /boothleh/reglages.html
 * séparément — même garde d'accès que /dashboard/boothleh et /dashboard/boothleh/[id].
 */
export default async function BoothlehGlobalSettingsPage() {
  const session = await getStudioSession();
  if (!session) redirect("/login");
  const studioId = session.user.studioId;

  const [boothlehPlanRows, boothlehLive] = await Promise.all([
    prisma.$queryRaw<{ boothlehEnabled: boolean }[]>`
      SELECT p."boothlehEnabled" FROM "Studio" s JOIN "Plan" p ON p."id" = s."planId"
      WHERE s."id" = ${studioId}
    `,
    isFeatureLive("boothleh"),
  ]);
  const hasAccess = Boolean(boothlehPlanRows[0]?.boothlehEnabled) && boothlehLive;
  if (!hasAccess) redirect("/dashboard/boothleh");

  return <BoothlehGlobalSettings />;
}
