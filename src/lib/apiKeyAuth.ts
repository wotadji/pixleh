import { createHash, randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { AccessError } from "@/lib/access";

/**
 * Authentification machine-à-machine pour les routes /api/public/* (intégration BoothLeh —
 * appareil de reconnaissance faciale, voir cahier des charges BoothLeh, remplace Google
 * Drive comme stockage de l'événement). Lit l'en-tête `Authorization: Bearer <clé>` et
 * compare l'empreinte SHA-256 de la clé fournie à ApiKey.keyHash — même principe que
 * CRON_SECRET (voir src/app/api/cron/*) mais une clé par studio plutôt qu'un secret global
 * partagé, puisque plusieurs studios BoothLeh indépendants doivent pouvoir utiliser
 * l'intégration en parallèle sans se voir les uns les autres.
 *
 * Jamais de session NextAuth ici : ces routes sont appelées serveur à serveur par le
 * backend Python de BoothLeh, qui n'a ni navigateur ni cookie.
 */
export async function requireApiKey(req: Request): Promise<{ studioId: string; apiKeyId: string }> {
  const header = req.headers.get("authorization");
  const provided = header?.replace(/^Bearer\s+/i, "").trim();
  if (!provided) {
    throw new AccessError("En-tête 'Authorization: Bearer <clé>' manquant", 401);
  }

  const keyHash = createHash("sha256").update(provided).digest("hex");
  const apiKey = await prisma.apiKey.findUnique({ where: { keyHash } });
  if (!apiKey || apiKey.revokedAt) {
    throw new AccessError("Clé API invalide ou révoquée", 401);
  }

  // Fire-and-forget : ne bloque pas la réponse pour une simple mise à jour de confort
  // (affichée dans la liste des clés du dashboard, voir /dashboard/settings/api-keys).
  prisma.apiKey.update({ where: { id: apiKey.id }, data: { lastUsedAt: new Date() } }).catch(() => {});

  return { studioId: apiKey.studioId, apiKeyId: apiKey.id };
}

/**
 * Génère une nouvelle clé API en clair (préfixe `bl_live_` + 48 caractères hex aléatoires),
 * à afficher UNE SEULE FOIS au studio au moment de la création (voir POST
 * /api/settings/api-keys) — seule l'empreinte SHA-256 est conservée en base, comme un mot
 * de passe. `prefix` (12 premiers caractères, jamais secret à lui seul) permet de
 * reconnaître la clé dans la liste du dashboard sans pouvoir la deviner ni la réutiliser.
 */
export function generateApiKey(): { plain: string; prefix: string; hash: string } {
  const raw = randomBytes(24).toString("hex");
  const plain = `bl_live_${raw}`;
  const prefix = plain.slice(0, 12);
  const hash = createHash("sha256").update(plain).digest("hex");
  return { plain, prefix, hash };
}
