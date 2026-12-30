/**
 * Disposition de la page d'accueil du site vitrine du studio (/s/[studioSlug]) — chantier
 * "CMS site vitrine photographe", 29/12/2026 (demande d'Adriel : pouvoir réordonner/masquer
 * les sections de sa page, comme les templates concurrents envoyés en référence).
 *
 * Réutilise le champ `Page.sections` (Json), qui existait déjà dans le schéma mais n'était
 * en pratique qu'un simple miroir figé de heroTitle/heroSubtitle (voir l'ancien code de
 * /api/settings : `[{type:"hero",...}, {type:"gallery-grid"}]`, toujours les 2 mêmes entrées,
 * jamais réordonnable). `normalizeStudioSections` reconnaît cette ancienne forme (elle ne
 * correspond pas au nouveau format ci-dessous) et retombe sur l'ordre par défaut — donc
 * AUCUNE migration de données n'est nécessaire, les studios existants gardent exactement le
 * même rendu qu'avant tant qu'ils n'ont pas touché à "Disposition de la page".
 *
 * Volontairement pas de nouveau modèle Prisma : `Page.sections` est déjà un Json existant,
 * ça évite un nouveau `prisma db push` (problème de Docker local rencontré par Adriel le
 * 29/12/2026 sur le chantier précédent).
 */

export type StudioSectionKey = "hero" | "portfolioPreview" | "about" | "contactCta";

export const STUDIO_SECTION_KEYS: StudioSectionKey[] = ["hero", "portfolioPreview", "about", "contactCta"];

/** Contenu propre à chaque section, qui voyage avec elle quand on réordonne (voir
 * `reorderStudioSections`) — pas de forme commune imposée, chaque clé lit ses propres
 * champs dans `getSectionData`. */
export interface StudioPageSection {
  key: StudioSectionKey;
  enabled: boolean;
  data: Record<string, string>;
}

export const DEFAULT_STUDIO_SECTIONS: StudioPageSection[] = STUDIO_SECTION_KEYS.map((key) => ({
  key,
  enabled: true,
  data: {},
}));

function isValidSection(s: unknown): s is StudioPageSection {
  return (
    !!s &&
    typeof s === "object" &&
    typeof (s as { key?: unknown }).key === "string" &&
    (STUDIO_SECTION_KEYS as string[]).includes((s as { key: string }).key)
  );
}

/** Lit `Page.sections` (valeur brute venant de la base, forme libre) et renvoie toujours un
 * tableau complet et valide : les 4 sections connues, dans un ordre défini, avec `enabled`
 * et `data`. Toute entrée invalide/inconnue est ignorée ; toute section manquante est
 * ajoutée à la fin (activée, données vides) — utile aussi si une 5e section est ajoutée plus
 * tard : les studios qui ont déjà personnalisé leur ordre la verront apparaître à la fin
 * plutôt que de planter ou de la faire disparaître. */
export function normalizeStudioSections(raw: unknown): StudioPageSection[] {
  const valid = Array.isArray(raw) ? raw.filter(isValidSection) : [];
  if (valid.length === 0) {
    // Ancien format, écrit par /api/settings avant le 29/12/2026 : toujours les 2 mêmes
    // entrées `{type:"hero", title, subtitle}` / `{type:"gallery-grid"}`, jamais
    // réordonnables. On en récupère le titre/sous-titre du hero pour ne pas faire
    // disparaître le texte déjà saisi par un studio (ex: Adriel lui-même) au moment du
    // passage au nouveau format.
    const legacyHero = Array.isArray(raw)
      ? (raw as Array<{ type?: string; title?: string; subtitle?: string }>).find((s) => s?.type === "hero")
      : undefined;
    if (!legacyHero) return DEFAULT_STUDIO_SECTIONS;
    return DEFAULT_STUDIO_SECTIONS.map((s) =>
      s.key === "hero"
        ? { ...s, data: { title: legacyHero.title || "", subtitle: legacyHero.subtitle || "" } }
        : s
    );
  }
  const present = new Set(valid.map((s) => s.key));
  const missing = STUDIO_SECTION_KEYS.filter((k) => !present.has(k)).map((key) => ({
    key,
    enabled: true,
    data: {},
  }));
  return [...valid.map((s) => ({ key: s.key, enabled: s.enabled !== false, data: s.data || {} })), ...missing];
}

/** Données de la section `key` (ex: titre/sous-titre du hero), ou `{}` si absente. */
export function getSectionData(sections: StudioPageSection[], key: StudioSectionKey): Record<string, string> {
  return sections.find((s) => s.key === key)?.data || {};
}

/** Remplace (en la fusionnant) la `data` de la section `key`, sans toucher à l'ordre ni à
 * `enabled` des autres sections — utilisé quand on enregistre juste le texte d'une section
 * (ex: titre du hero) depuis le formulaire, indépendamment de "Disposition de la page". */
export function setSectionData(
  sections: StudioPageSection[],
  key: StudioSectionKey,
  data: Record<string, string>
): StudioPageSection[] {
  const next = normalizeStudioSections(sections);
  return next.map((s) => (s.key === key ? { ...s, data: { ...s.data, ...data } } : s));
}

/** Remplace l'ordre et l'état `enabled` des sections (envoyé par l'éditeur "Disposition de
 * la page") tout en conservant la `data` déjà enregistrée pour chaque clé — on ne reçoit du
 * client que `{key, enabled}[]`, jamais le contenu, donc il ne faut surtout pas l'écraser. */
export function reorderStudioSections(
  current: StudioPageSection[],
  order: { key: StudioSectionKey; enabled: boolean }[]
): StudioPageSection[] {
  const byKey = new Map(normalizeStudioSections(current).map((s) => [s.key, s]));
  const validOrder = order.filter((o) => (STUDIO_SECTION_KEYS as string[]).includes(o.key));
  const seen = new Set<string>();
  const reordered: StudioPageSection[] = [];
  for (const o of validOrder) {
    if (seen.has(o.key)) continue;
    seen.add(o.key);
    const existing = byKey.get(o.key);
    reordered.push({ key: o.key, enabled: o.enabled !== false, data: existing?.data || {} });
  }
  // Toute clé connue absente de `order` (ex: nouvelle section ajoutée après coup) est
  // ajoutée à la fin plutôt que perdue.
  for (const key of STUDIO_SECTION_KEYS) {
    if (!seen.has(key)) {
      const existing = byKey.get(key);
      reordered.push({ key, enabled: existing?.enabled ?? true, data: existing?.data || {} });
    }
  }
  return reordered;
}
