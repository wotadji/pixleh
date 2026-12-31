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

export type StudioSectionKey =
  | "hero"
  | "portfolioPreview"
  | "testimonials"
  | "about"
  | "services"
  | "contactCta";

export const STUDIO_SECTION_KEYS: StudioSectionKey[] = [
  "hero",
  "portfolioPreview",
  "testimonials",
  "about",
  "services",
  "contactCta",
];

/** Contenu propre à chaque section, qui voyage avec elle quand on réordonne (voir
 * `reorderStudioSections`) — pas de forme commune imposée, chaque clé lit ses propres
 * champs dans `getSectionData`/`getSectionItems`. `data` porte les champs scalaires (ex:
 * titre/sous-titre du hero) ; `items` porte les listes (30/12/2026 : avis pour
 * "testimonials", prestations pour "services" — sans tarif, demande explicite d'Adriel). */
export interface StudioPageSection {
  key: StudioSectionKey;
  enabled: boolean;
  data: Record<string, string>;
  items: Array<Record<string, string>>;
}

export const DEFAULT_STUDIO_SECTIONS: StudioPageSection[] = STUDIO_SECTION_KEYS.map((key) => ({
  key,
  // "testimonials"/"services" (30/12/2026) démarrent désactivés par défaut : un studio
  // existant n'a encore aucun avis/prestation saisi, autant ne pas afficher un bloc vide
  // tant qu'il n'a rien ajouté (contrairement aux 4 sections historiques, déjà actives).
  enabled: key !== "testimonials" && key !== "services",
  data: {},
  items: [],
}));

function isValidSection(s: unknown): s is StudioPageSection {
  return (
    !!s &&
    typeof s === "object" &&
    typeof (s as { key?: unknown }).key === "string" &&
    (STUDIO_SECTION_KEYS as string[]).includes((s as { key: string }).key)
  );
}

function defaultEnabledFor(key: StudioSectionKey): boolean {
  return DEFAULT_STUDIO_SECTIONS.find((s) => s.key === key)?.enabled ?? true;
}

/** Lit `Page.sections` (valeur brute venant de la base, forme libre) et renvoie toujours un
 * tableau complet et valide : les sections connues, dans un ordre défini, avec `enabled`,
 * `data` et `items`. Toute entrée invalide/inconnue est ignorée ; toute section manquante
 * est ajoutée à la fin avec SON activation par défaut (voir `defaultEnabledFor` — utile
 * notamment pour "testimonials"/"services", ajoutées le 30/12/2026 : un studio qui avait
 * déjà personnalisé son ordre avant leur existence les voit apparaître désactivées, pas
 * affichées vides) — utile aussi pour une future section : les studios qui ont déjà
 * personnalisé leur ordre la verront apparaître à la fin plutôt que de planter ou de la
 * faire disparaître. */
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
    enabled: defaultEnabledFor(key),
    data: {},
    items: [],
  }));
  return [
    ...valid.map((s) => ({
      key: s.key,
      enabled: s.enabled !== false,
      data: s.data || {},
      items: Array.isArray(s.items) ? s.items : [],
    })),
    ...missing,
  ];
}

/** Données de la section `key` (ex: titre/sous-titre du hero), ou `{}` si absente. */
export function getSectionData(sections: StudioPageSection[], key: StudioSectionKey): Record<string, string> {
  return sections.find((s) => s.key === key)?.data || {};
}

/** Liste d'éléments de la section `key` (avis pour "testimonials", prestations pour
 * "services"), ou `[]` si absente/vide. */
export function getSectionItems(sections: StudioPageSection[], key: StudioSectionKey): Array<Record<string, string>> {
  return sections.find((s) => s.key === key)?.items || [];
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

/** Remplace (intégralement, pas fusionné) la liste `items` de la section `key` — une liste
 * d'avis/prestations se réécrit en bloc depuis l'éditeur (ajout/suppression/réordonnancement
 * d'éléments), contrairement à `data` qui se fusionne champ par champ. */
export function setSectionItems(
  sections: StudioPageSection[],
  key: StudioSectionKey,
  items: Array<Record<string, string>>
): StudioPageSection[] {
  const next = normalizeStudioSections(sections);
  return next.map((s) => (s.key === key ? { ...s, items } : s));
}

/** Remplace l'ordre et l'état `enabled` des sections (envoyé par l'éditeur "Disposition de
 * la page") tout en conservant la `data`/`items` déjà enregistrés pour chaque clé — on ne
 * reçoit du client que `{key, enabled}[]`, jamais le contenu, donc il ne faut surtout pas
 * l'écraser. */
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
    reordered.push({
      key: o.key,
      enabled: o.enabled !== false,
      data: existing?.data || {},
      items: existing?.items || [],
    });
  }
  // Toute clé connue absente de `order` (ex: nouvelle section ajoutée après coup) est
  // ajoutée à la fin plutôt que perdue.
  for (const key of STUDIO_SECTION_KEYS) {
    if (!seen.has(key)) {
      const existing = byKey.get(key);
      reordered.push({
        key,
        enabled: existing?.enabled ?? defaultEnabledFor(key),
        data: existing?.data || {},
        items: existing?.items || [],
      });
    }
  }
  return reordered;
}

/**
 * Templates (chantier "CMS site vitrine", 30-31/12/2026) — chaque template reproduit la
 * structure RÉELLE d'un des 23 sites Pixieset envoyés par Adriel en référence (retour du
 * 31/12 : "4 c'est très rigide... sors tous ces sites, liste l'ensemble de ces templates").
 * Un template = un préréglage : un ordre/activation des 6 sections + une des 5 familles de
 * mise en page (`StudioLayoutVariant`, voir HeroCarousel/PortfolioGrid/page.tsx) qui
 * reproduit l'allure structurelle réelle du site d'origine — jamais juste une couleur.
 * Plusieurs templates partagent la même famille (ex: Morgan et Dahlia sont tous deux
 * "classic") exactement comme plusieurs sites Pixieset partagent le même moteur de mise en
 * page sous des habillages différents. Choisir un template NE TOUCHE JAMAIS au texte déjà
 * saisi (voir `applyTemplate`) : seuls l'ordre, l'état actif/inactif et l'habillage
 * changent. Le nom (`name`) est un prénom/nom propre, identique dans toutes les langues —
 * stocké ici en clair plutôt que dans dictionaries.ts (contrairement à l'habillage visuel,
 * pas de valeur à le traduire).
 */
export type StudioLayoutVariant = "classic" | "editorial" | "bold" | "minimal" | "gallery" | "coverflow";

export const STUDIO_LAYOUT_VARIANTS: StudioLayoutVariant[] = [
  "classic",
  "editorial",
  "bold",
  "minimal",
  "gallery",
  // Carrousel "éventail" (31/12/2026, retour d'Adriel sur une vidéo de référence envoyée :
  // cartes arrondies en éventail, celle du centre en focus, cf. HeroCarousel.tsx) — pas issu
  // d'un des 23 sites Pixieset, c'est pourquoi son seul template (voir "eclat" plus bas) n'a
  // pas de nom propre mais un nom descriptif.
  "coverflow",
];

export type StudioTemplateId =
  | "morgan"
  | "jennifer"
  | "malibu"
  | "berlin"
  | "odette"
  | "dahlia"
  | "murray"
  | "julia"
  | "onyx"
  | "enzo"
  | "blanche"
  | "montana"
  | "otis"
  | "lisbon"
  | "oslo"
  | "tuscany"
  | "skye"
  | "noah"
  | "mono"
  | "esther"
  | "colorado"
  | "savannah"
  | "essa"
  | "eclat";

/**
 * Choix de mise en page INDÉPENDANT par bloc (31/12/2026, retour d'Adriel : "je veux
 * choisir moi-même le type de carrousel, le type d'à propos... pour le moment c'est très
 * rigide"). Un template reste un préréglage pratique (il fixe `layoutVariant`, qui sert de
 * valeur par défaut), mais le photographe peut ensuite surcharger CHAQUE bloc
 * indépendamment — l'un n'empêche pas l'autre, exactement comme choisir un thème WordPress
 * n'empêche pas de changer la mise en page d'un widget précis ensuite. La surcharge est
 * stockée dans `data.layout` de la section concernée (hero/portfolioPreview/about) ; `""`
 * ou une valeur invalide retombe sur le réglage du template.
 */
export type StudioAboutLayout = "textLeft" | "textRight" | "stacked" | "overlay" | "textOnly";

export const STUDIO_ABOUT_LAYOUTS: StudioAboutLayout[] = ["textLeft", "textRight", "stacked", "overlay", "textOnly"];

function isStudioLayoutVariant(v: unknown): v is StudioLayoutVariant {
  return typeof v === "string" && (STUDIO_LAYOUT_VARIANTS as string[]).includes(v);
}

function isStudioAboutLayout(v: unknown): v is StudioAboutLayout {
  return typeof v === "string" && (STUDIO_ABOUT_LAYOUTS as string[]).includes(v);
}

/** Mise en page "à propos" par défaut pour chaque famille de template, tant que le
 * photographe n'a pas choisi la sienne explicitement. */
const DEFAULT_ABOUT_LAYOUT_FOR_VARIANT: Record<StudioLayoutVariant, StudioAboutLayout> = {
  classic: "textLeft",
  editorial: "stacked",
  bold: "overlay",
  minimal: "textOnly",
  gallery: "textOnly",
  coverflow: "overlay",
};

/** Style du carrousel hero réellement utilisé : la surcharge du bloc si elle existe
 * (`data.layout` de la section "hero"), sinon la famille du template. */
export function resolveHeroStyle(
  sections: StudioPageSection[],
  templateLayoutVariant: StudioLayoutVariant
): StudioLayoutVariant {
  const override = getSectionData(sections, "hero").layout;
  return isStudioLayoutVariant(override) ? override : templateLayoutVariant;
}

/** Style de grille portfolio réellement utilisé : la surcharge du bloc si elle existe
 * (`data.layout` de la section "portfolioPreview"), sinon la famille du template. "coverflow"
 * n'a pas de rendu de grille dédié (PortfolioGrid retombe sur "classic") — exclu de la
 * liste proposée au choix dans le dashboard. */
export function resolvePortfolioStyle(
  sections: StudioPageSection[],
  templateLayoutVariant: StudioLayoutVariant
): StudioLayoutVariant {
  const override = getSectionData(sections, "portfolioPreview").layout;
  return isStudioLayoutVariant(override) ? override : templateLayoutVariant;
}

/** Mise en page "à propos" réellement utilisée : la surcharge du bloc si elle existe
 * (`data.layout` de la section "about"), sinon celle associée par défaut à la famille du
 * template (voir `DEFAULT_ABOUT_LAYOUT_FOR_VARIANT`). */
export function resolveAboutLayout(
  sections: StudioPageSection[],
  templateLayoutVariant: StudioLayoutVariant
): StudioAboutLayout {
  const override = getSectionData(sections, "about").layout;
  return isStudioAboutLayout(override) ? override : DEFAULT_ABOUT_LAYOUT_FOR_VARIANT[templateLayoutVariant];
}

export const STUDIO_TEMPLATE_IDS: StudioTemplateId[] = [
  "morgan",
  "jennifer",
  "malibu",
  "berlin",
  "odette",
  "dahlia",
  "murray",
  "julia",
  "onyx",
  "enzo",
  "blanche",
  "montana",
  "otis",
  "lisbon",
  "oslo",
  "tuscany",
  "skye",
  "noah",
  "mono",
  "esther",
  "colorado",
  "savannah",
  "essa",
  "eclat",
];

export interface StudioTemplate {
  id: StudioTemplateId;
  /** Prénom/nom du site Pixieset d'origine (ex: "Morgan", "Odette") — affiché tel quel,
   * dans toutes les langues. */
  name: string;
  /** Famille de mise en page (voir `StudioLayoutVariant`) — pilote la structure réelle du
   * hero/portfolio/à propos (HeroCarousel, PortfolioGrid, renderAbout dans page.tsx). */
  layoutVariant: StudioLayoutVariant;
  /** Ordre/activation par défaut des sections pour ce template (même forme que reçue par
   * `reorderStudioSections`) — le contenu (`data`/`items`) de chaque section est toujours
   * conservé. Reproduit l'inventaire réel du site d'origine (ex: Essa n'a ni hero ni
   * portfolio — site "tout en mots" ; Malibu/Berlin/Lisbon/Oslo/Tuscany n'ont qu'une
   * galerie, sans aucun texte). */
  sections: { key: StudioSectionKey; enabled: boolean }[];
}

function sections(
  order: StudioSectionKey[],
  enabled: StudioSectionKey[]
): { key: StudioSectionKey; enabled: boolean }[] {
  const enabledSet = new Set(enabled);
  return order.map((key) => ({ key, enabled: enabledSet.has(key) }));
}

export const STUDIO_TEMPLATES: Record<StudioTemplateId, StudioTemplate> = {
  morgan: {
    id: "morgan",
    name: "Morgan",
    layoutVariant: "classic",
    sections: sections(
      ["hero", "about", "portfolioPreview", "testimonials", "contactCta", "services"],
      ["hero", "about", "portfolioPreview", "testimonials", "contactCta"]
    ),
  },
  jennifer: {
    id: "jennifer",
    name: "Jennifer",
    layoutVariant: "classic",
    sections: sections(
      ["hero", "about", "portfolioPreview", "testimonials", "services", "contactCta"],
      ["hero", "about", "portfolioPreview", "testimonials", "services", "contactCta"]
    ),
  },
  malibu: {
    id: "malibu",
    name: "Malibu",
    layoutVariant: "gallery",
    sections: sections(
      ["portfolioPreview", "hero", "about", "testimonials", "services", "contactCta"],
      ["portfolioPreview"]
    ),
  },
  berlin: {
    id: "berlin",
    name: "Berlin",
    layoutVariant: "gallery",
    sections: sections(
      ["portfolioPreview", "hero", "about", "testimonials", "services", "contactCta"],
      ["portfolioPreview"]
    ),
  },
  odette: {
    id: "odette",
    name: "Odette",
    layoutVariant: "editorial",
    sections: sections(
      ["hero", "about", "portfolioPreview", "testimonials", "services", "contactCta"],
      ["hero", "about", "portfolioPreview", "contactCta"]
    ),
  },
  dahlia: {
    id: "dahlia",
    name: "Dahlia",
    layoutVariant: "classic",
    sections: sections(
      ["hero", "about", "portfolioPreview", "testimonials", "services", "contactCta"],
      ["hero", "about", "portfolioPreview", "testimonials", "contactCta"]
    ),
  },
  murray: {
    id: "murray",
    name: "Murray",
    layoutVariant: "editorial",
    sections: sections(
      ["hero", "about", "services", "portfolioPreview", "testimonials", "contactCta"],
      ["hero", "about", "services", "portfolioPreview", "contactCta"]
    ),
  },
  julia: {
    id: "julia",
    name: "Julia",
    layoutVariant: "editorial",
    sections: sections(
      ["hero", "about", "portfolioPreview", "testimonials", "services", "contactCta"],
      ["hero", "about", "portfolioPreview", "contactCta"]
    ),
  },
  onyx: {
    id: "onyx",
    name: "Onyx",
    layoutVariant: "classic",
    // Témoignages AVANT le portfolio (ordre réel du site Onyx) — démontre que l'ordre des
    // sections n'est pas figé par famille, juste un préréglage parmi d'autres.
    sections: sections(
      ["hero", "about", "testimonials", "portfolioPreview", "services", "contactCta"],
      ["hero", "about", "testimonials", "portfolioPreview", "contactCta"]
    ),
  },
  enzo: {
    id: "enzo",
    name: "Enzo",
    layoutVariant: "bold",
    sections: sections(
      ["hero", "portfolioPreview", "testimonials", "contactCta", "about", "services"],
      ["hero", "portfolioPreview", "testimonials", "contactCta"]
    ),
  },
  blanche: {
    id: "blanche",
    name: "Blanche",
    layoutVariant: "editorial",
    sections: sections(
      ["hero", "portfolioPreview", "contactCta", "about", "testimonials", "services"],
      ["hero", "portfolioPreview", "contactCta"]
    ),
  },
  montana: {
    id: "montana",
    name: "Montana",
    layoutVariant: "minimal",
    sections: sections(
      ["hero", "about", "portfolioPreview", "testimonials", "services", "contactCta"],
      ["hero", "about", "portfolioPreview"]
    ),
  },
  otis: {
    id: "otis",
    name: "Otis",
    layoutVariant: "classic",
    sections: sections(
      ["hero", "about", "portfolioPreview", "testimonials", "services", "contactCta"],
      ["hero", "about", "portfolioPreview", "testimonials", "contactCta"]
    ),
  },
  lisbon: {
    id: "lisbon",
    name: "Lisbon",
    layoutVariant: "gallery",
    sections: sections(
      ["portfolioPreview", "about", "hero", "testimonials", "services", "contactCta"],
      ["portfolioPreview", "about"]
    ),
  },
  oslo: {
    id: "oslo",
    name: "Oslo",
    layoutVariant: "gallery",
    sections: sections(
      ["portfolioPreview", "hero", "about", "testimonials", "services", "contactCta"],
      ["portfolioPreview"]
    ),
  },
  tuscany: {
    id: "tuscany",
    name: "Tuscany",
    layoutVariant: "gallery",
    sections: sections(
      ["portfolioPreview", "hero", "about", "testimonials", "services", "contactCta"],
      ["portfolioPreview"]
    ),
  },
  skye: {
    id: "skye",
    name: "Skye",
    layoutVariant: "editorial",
    sections: sections(
      ["hero", "about", "portfolioPreview", "testimonials", "services", "contactCta"],
      ["hero", "about", "portfolioPreview", "contactCta"]
    ),
  },
  noah: {
    id: "noah",
    name: "Noah",
    layoutVariant: "classic",
    sections: sections(
      ["hero", "about", "portfolioPreview", "testimonials", "services", "contactCta"],
      ["hero", "about", "portfolioPreview", "contactCta"]
    ),
  },
  mono: {
    id: "mono",
    name: "Mono",
    layoutVariant: "minimal",
    sections: sections(
      ["hero", "about", "portfolioPreview", "testimonials", "services", "contactCta"],
      ["hero", "about", "portfolioPreview", "testimonials", "contactCta"]
    ),
  },
  esther: {
    id: "esther",
    name: "Esther",
    layoutVariant: "bold",
    sections: sections(
      ["hero", "portfolioPreview", "about", "services", "testimonials", "contactCta"],
      ["hero", "portfolioPreview", "about", "services", "contactCta"]
    ),
  },
  colorado: {
    id: "colorado",
    name: "Colorado",
    layoutVariant: "classic",
    sections: sections(
      ["hero", "about", "portfolioPreview", "services", "testimonials", "contactCta"],
      ["hero", "about", "portfolioPreview", "services", "testimonials", "contactCta"]
    ),
  },
  savannah: {
    id: "savannah",
    name: "Savannah",
    layoutVariant: "editorial",
    sections: sections(
      ["hero", "portfolioPreview", "contactCta", "about", "testimonials", "services"],
      ["hero", "portfolioPreview", "contactCta"]
    ),
  },
  essa: {
    id: "essa",
    name: "Essa",
    layoutVariant: "minimal",
    // Essa n'a ni hero (aucune photo) ni portfolio sur sa page d'accueil : un site "tout en
    // mots" — à propos, témoignages puis contact, rien d'autre. Montre qu'un template peut
    // désactiver des sections qu'on croirait indispensables.
    sections: sections(
      ["about", "testimonials", "contactCta", "hero", "portfolioPreview", "services"],
      ["about", "testimonials", "contactCta"]
    ),
  },
  eclat: {
    id: "eclat",
    name: "Éclat",
    // Carrousel "éventail" (31/12/2026) : pas un des 23 sites Pixieset, mais une vidéo de
    // référence envoyée par Adriel (cartes arrondies en éventail, celle du centre en
    // focus) — voir le rendu dans HeroCarousel.tsx (variant "coverflow").
    layoutVariant: "coverflow",
    sections: sections(
      ["hero", "about", "portfolioPreview", "testimonials", "services", "contactCta"],
      ["hero", "about", "portfolioPreview", "contactCta"]
    ),
  },
};

export interface StudioSiteConfig {
  templateId: StudioTemplateId;
  sections: StudioPageSection[];
}

function isStudioTemplateId(v: unknown): v is StudioTemplateId {
  return typeof v === "string" && (STUDIO_TEMPLATE_IDS as string[]).includes(v);
}

/** Lit `Page.sections` et renvoie toujours un `{ templateId, sections }` complet. Accepte
 * 3 formes, de la plus récente à la plus ancienne : (1) `{ templateId, sections }` (depuis
 * l'introduction des templates) ; (2) un tableau nu de sections (Phase 1, 29/12/2026,
 * potentiellement déjà en production) → templateId retombe sur "morgan" (famille "classic",
 * visuellement identique à l'ancien rendu historique) ; (3) l'ancien format figé
 * pré-Phase-1 (voir `normalizeStudioSections`), également "morgan". */
export function normalizeStudioSiteConfig(raw: unknown): StudioSiteConfig {
  if (raw && typeof raw === "object" && !Array.isArray(raw) && Array.isArray((raw as { sections?: unknown }).sections)) {
    const obj = raw as { templateId?: unknown; sections: unknown };
    return {
      templateId: isStudioTemplateId(obj.templateId) ? obj.templateId : "morgan",
      sections: normalizeStudioSections(obj.sections),
    };
  }
  return { templateId: "morgan", sections: normalizeStudioSections(raw) };
}

/** Applique le préréglage ordre/activation du template choisi, en conservant le contenu
 * (`data`/`items`) déjà saisi dans chaque section — voir le commentaire au-dessus de
 * `StudioTemplateId`. */
export function applyTemplate(config: StudioSiteConfig, templateId: StudioTemplateId): StudioSiteConfig {
  const template = STUDIO_TEMPLATES[templateId];
  return { templateId, sections: reorderStudioSections(config.sections, template.sections) };
}

/**
 * Habillage visuel de chaque FAMILLE de mise en page (typographie des titres, style du
 * bouton "Appel à l'action") — partagé entre la page publique
 * (src/app/(public-site)/s/[studioSlug]/page.tsx) et l'aperçu de l'éditeur (Dashboard >
 * Site vitrine > Choisir un template), pour que l'aperçu ne mente jamais sur le rendu réel.
 * Keyé par `StudioLayoutVariant` (5 familles), pas par template (23) : plusieurs templates
 * de la même famille partagent le même habillage, comme leurs sites Pixieset d'origine
 * partagent le même moteur de mise en page. Le bouton CTA de "bold" se pare de la couleur
 * de marque du studio si elle est définie (voir `ctaButtonColor`) ; `ctaButtonDefaultColor`
 * est la couleur de repli utilisée quand le studio n'en a pas choisi.
 */
export interface StudioTemplateStyle {
  heading: string;
  ctaSection: string;
  ctaTitle: string;
  ctaSubtitle: string;
  ctaButton: string;
  ctaButtonDefaultColor?: string;
}

export const TEMPLATE_VISUAL_STYLES: Record<StudioLayoutVariant, StudioTemplateStyle> = {
  classic: {
    heading: "font-serif text-3xl font-bold sm:text-4xl",
    ctaSection: "bg-gray-50",
    ctaTitle: "font-serif text-2xl font-bold sm:text-3xl",
    ctaSubtitle: "mt-3 text-gray-600",
    ctaButton:
      "mt-6 inline-block rounded-full bg-gray-900 px-8 py-3 text-sm uppercase tracking-widest text-white transition-colors hover:bg-gray-700",
  },
  editorial: {
    heading: "font-serif text-3xl font-normal tracking-wide sm:text-4xl",
    ctaSection: "bg-white",
    ctaTitle: "font-serif text-2xl font-normal tracking-wide sm:text-3xl",
    ctaSubtitle: "mt-3 text-gray-600",
    ctaButton:
      "mt-6 inline-block border-b border-gray-900 pb-1 text-sm uppercase tracking-[0.2em] text-gray-900 transition-colors hover:border-gray-400 hover:text-gray-400",
  },
  bold: {
    heading: "font-sans text-3xl font-black uppercase tracking-tight sm:text-4xl",
    ctaSection: "bg-gray-900",
    ctaTitle: "font-sans text-2xl font-black uppercase tracking-tight text-white sm:text-3xl",
    ctaSubtitle: "mt-3 text-gray-300",
    ctaButton:
      "mt-6 inline-block px-10 py-4 text-sm font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-80",
    ctaButtonDefaultColor: "#4f46e5",
  },
  minimal: {
    heading: "font-sans text-3xl font-light tracking-wide sm:text-4xl",
    ctaSection: "bg-white",
    ctaTitle: "font-sans text-2xl font-light tracking-wide sm:text-3xl",
    ctaSubtitle: "mt-3 text-gray-500",
    ctaButton:
      "mt-6 inline-block rounded-full border border-gray-900 px-8 py-3 text-sm uppercase tracking-widest text-gray-900 transition-colors hover:bg-gray-900 hover:text-white",
  },
  gallery: {
    heading: "font-sans text-2xl font-normal tracking-wide sm:text-3xl",
    ctaSection: "bg-white",
    ctaTitle: "font-sans text-xl font-normal tracking-wide sm:text-2xl",
    ctaSubtitle: "mt-3 text-gray-500",
    ctaButton:
      "mt-6 inline-block border border-gray-300 px-7 py-2.5 text-xs uppercase tracking-widest text-gray-700 transition-colors hover:border-gray-900 hover:text-gray-900",
  },
  coverflow: {
    heading: "font-sans text-3xl font-semibold tracking-tight sm:text-4xl",
    ctaSection: "bg-gray-950",
    ctaTitle: "font-sans text-2xl font-semibold tracking-tight text-white sm:text-3xl",
    ctaSubtitle: "mt-3 text-gray-400",
    ctaButton:
      "mt-6 inline-block rounded-full bg-white px-8 py-3 text-sm font-semibold uppercase tracking-widest text-gray-950 transition-colors hover:bg-gray-200",
  },
};
