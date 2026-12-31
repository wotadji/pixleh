"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { PageSpinner } from "@/components/ui/Spinner";
import {
  DEFAULT_STUDIO_SECTIONS,
  STUDIO_TEMPLATE_IDS,
  STUDIO_TEMPLATES,
  STUDIO_LAYOUT_VARIANTS,
  STUDIO_ABOUT_LAYOUTS,
  resolveHeroStyle,
  resolvePortfolioStyle,
  resolveAboutLayout,
  type StudioPageSection,
  type StudioSectionKey,
  type StudioTemplateId,
  type StudioLayoutVariant,
  type StudioAboutLayout,
} from "@/lib/studioSitePage";
import { TemplatePreview } from "@/components/studio/TemplatePreview";
import { RichTextEditor } from "@/components/studio/RichTextEditor";

interface StudioSettingsForm {
  heroTitle: string;
  heroSubtitle: string;
  aboutTitle: string;
  aboutBody: string;
  contactEmail: string;
  contactPhone: string;
  instagramUrl: string;
  facebookUrl: string;
  ctaTitle: string;
  ctaSubtitle: string;
  ctaButtonLabel: string;
}

// Libellés des styles par bloc (31/12/2026) -- noms descriptifs courts, pas encore
// traduits par locale (comme STUDIO_TEMPLATES.name, voir studioSitePage.ts) : à
// internationaliser si besoin plus tard, la priorité immédiate était la flexibilité du
// choix, pas les 6 langues pour 16 libellés.
const HERO_STYLE_OPTIONS: { value: StudioLayoutVariant; label: string }[] = [
  { value: "classic", label: "Classique" },
  { value: "editorial", label: "Éditorial" },
  { value: "bold", label: "Affirmé" },
  { value: "minimal", label: "Minimal" },
  { value: "gallery", label: "Galerie" },
  { value: "coverflow", label: "Éventail" },
];

// "coverflow" n'a pas de rendu de grille dédié (PortfolioGrid retombe sur "classic") --
// exclu ici pour ne pas proposer un choix qui ne changerait rien visuellement.
const PORTFOLIO_STYLE_OPTIONS: { value: StudioLayoutVariant; label: string }[] = [
  { value: "classic", label: "Classique" },
  { value: "editorial", label: "Éditorial" },
  { value: "bold", label: "Affirmé" },
  { value: "minimal", label: "Minimal" },
  { value: "gallery", label: "Galerie" },
];

const ABOUT_LAYOUT_OPTIONS: { value: StudioAboutLayout; label: string }[] = [
  { value: "textLeft", label: "Texte à gauche" },
  { value: "textRight", label: "Texte à droite" },
  { value: "stacked", label: "Bandeau + texte" },
  { value: "overlay", label: "Photo en fond" },
  { value: "textOnly", label: "Texte seul" },
];

export default function WebsiteSettingsPage() {
  const { t } = useLanguage();
  const [form, setForm] = useState<StudioSettingsForm>({
    heroTitle: "",
    heroSubtitle: "",
    aboutTitle: "",
    aboutBody: "",
    contactEmail: "",
    contactPhone: "",
    instagramUrl: "",
    facebookUrl: "",
    ctaTitle: "",
    ctaSubtitle: "",
    ctaButtonLabel: "",
  });
  // Disposition de la page (ordre + activation des sections, chantier "CMS site vitrine
  // photographe", 29/12/2026) — voir src/lib/studioSitePage.ts. Initialisé à l'ordre par
  // défaut tant que le GET n'a pas répondu, pour ne jamais afficher une liste vide.
  const [sections, setSections] = useState<StudioPageSection[]>(DEFAULT_STUDIO_SECTIONS);
  const [templateId, setTemplateId] = useState<StudioTemplateId>("morgan");
  // Template actuellement affiché dans l'aperçu (survol/sélection) -- distinct de
  // `templateId`, qui est le template réellement enregistré : survoler un template dans la
  // liste met à jour l'aperçu sans rien enregistrer tant qu'on ne clique pas "Sélectionner".
  const [previewTemplateId, setPreviewTemplateId] = useState<StudioTemplateId>("morgan");
  const [templateSaving, setTemplateSaving] = useState<StudioTemplateId | null>(null);
  const [studioSlug, setStudioSlug] = useState("");
  const [studioDisplayName, setStudioDisplayName] = useState("");
  const [studioBrandColor, setStudioBrandColor] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  // Style indépendant par bloc (31/12/2026, retour d'Adriel : "je veux choisir moi-même le
  // type de carrousel, le type d'à propos... pour le moment c'est très rigide") — le
  // template choisi plus haut ne fixe qu'un point de départ par défaut (voir
  // resolveHeroStyle/resolvePortfolioStyle/resolveAboutLayout) ; chacun de ces 3 réglages
  // s'enregistre immédiatement au clic, comme le choix du template, indépendamment du
  // bouton "Enregistrer" du formulaire.
  const [heroStyle, setHeroStyleState] = useState<StudioLayoutVariant>("classic");
  const [portfolioStyle, setPortfolioStyleState] = useState<StudioLayoutVariant>("classic");
  const [aboutLayout, setAboutLayoutState] = useState<StudioAboutLayout>("textLeft");
  const [blockStyleSaving, setBlockStyleSaving] = useState<"hero" | "portfolio" | "about" | null>(null);
  // Sélection des galeries affichées sur l'accueil ("Sélectionnez vos portfolios", retour
  // d'Adriel 31/12/2026) — réutilise `Gallery.featuredHome`, déjà existant (icône maison
  // dans Dashboard > Galeries), plutôt que d'inventer un second mécanisme de sélection.
  const [galleries, setGalleries] = useState<
    Array<{ id: string; title: string; featuredHome: boolean }>
  >([]);
  const [galleriesLoading, setGalleriesLoading] = useState(true);
  const [galleryError, setGalleryError] = useState("");
  const FEATURED_HOME_MAX = 3;

  function applyLoadedData(d: { studio?: Record<string, unknown> & { slug?: string; name?: string; brandColor?: string | null; settings?: Record<string, unknown>; }; siteSections?: StudioPageSection[]; siteTemplateId?: StudioTemplateId }) {
    const studio = d.studio as (typeof d.studio & { slug: string; settings?: Record<string, string | undefined> }) | undefined;
    if (!studio) return;
    setStudioSlug(studio.slug);
    setStudioDisplayName(studio.name || "");
    setStudioBrandColor(studio.brandColor || null);
    if (Array.isArray(d.siteSections)) setSections(d.siteSections);
    if (d.siteTemplateId) {
      setTemplateId(d.siteTemplateId);
      setPreviewTemplateId(d.siteTemplateId);
    }
    const sectionsSource: StudioPageSection[] = Array.isArray(d.siteSections) ? d.siteSections : DEFAULT_STUDIO_SECTIONS;
    const resolvedTemplateId = d.siteTemplateId || "morgan";
    const layoutVariant = STUDIO_TEMPLATES[resolvedTemplateId].layoutVariant;
    setHeroStyleState(resolveHeroStyle(sectionsSource, layoutVariant));
    setPortfolioStyleState(resolvePortfolioStyle(sectionsSource, layoutVariant));
    setAboutLayoutState(resolveAboutLayout(sectionsSource, layoutVariant));
    const hero = sectionsSource.find((s) => s.key === "hero")?.data || {};
    const cta = sectionsSource.find((s) => s.key === "contactCta")?.data || {};
    const settings = studio.settings || {};
    setForm({
      heroTitle: hero.title || "",
      heroSubtitle: hero.subtitle || "",
      aboutTitle: settings.aboutTitle || "",
      aboutBody: settings.aboutBody || "",
      contactEmail: settings.contactEmail || "",
      contactPhone: settings.contactPhone || "",
      instagramUrl: settings.instagramUrl || "",
      facebookUrl: settings.facebookUrl || "",
      ctaTitle: cta.title || "",
      ctaSubtitle: cta.subtitle || "",
      ctaButtonLabel: cta.buttonLabel || "",
    });
  }

  function loadGalleries() {
    setGalleriesLoading(true);
    return fetch("/api/galleries")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.galleries)) {
          setGalleries(
            d.galleries.map((g: { id: string; title: string; featuredHome: boolean }) => ({
              id: g.id,
              title: g.title,
              featuredHome: g.featuredHome,
            }))
          );
        }
      })
      .finally(() => setGalleriesLoading(false));
  }

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then(applyLoadedData)
      .finally(() => setPageLoading(false));
    loadGalleries();
  }, []);

  if (pageLoading) return <PageSpinner />;

  // Choisir un template enregistre tout de suite (contrairement au reste du formulaire, qui
  // attend "Enregistrer") : un choix de template est une action en soi, le studio doit voir
  // immédiatement le nouvel ordre s'appliquer dans "Disposition de la page" juste en dessous
  // -- on recharge donc les réglages depuis le serveur après coup plutôt que de recalculer
  // l'ordre côté client.
  async function handleSelectTemplate(id: StudioTemplateId) {
    if (id === templateId || templateSaving) return;
    setTemplateSaving(id);
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ siteTemplateId: id }),
      });
      const fresh = await fetch("/api/settings").then((r) => r.json());
      applyLoadedData(fresh);
    } finally {
      setTemplateSaving(null);
    }
  }

  async function handleSetHeroStyle(value: StudioLayoutVariant) {
    if (value === heroStyle || blockStyleSaving) return;
    setBlockStyleSaving("hero");
    setHeroStyleState(value);
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ heroLayout: value }),
      });
    } finally {
      setBlockStyleSaving(null);
    }
  }

  async function handleSetPortfolioStyle(value: StudioLayoutVariant) {
    if (value === portfolioStyle || blockStyleSaving) return;
    setBlockStyleSaving("portfolio");
    setPortfolioStyleState(value);
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ portfolioLayout: value }),
      });
    } finally {
      setBlockStyleSaving(null);
    }
  }

  async function handleSetAboutLayout(value: StudioAboutLayout) {
    if (value === aboutLayout || blockStyleSaving) return;
    setBlockStyleSaving("about");
    setAboutLayoutState(value);
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aboutLayout: value }),
      });
    } finally {
      setBlockStyleSaving(null);
    }
  }

  async function toggleFeaturedHome(id: string, next: boolean) {
    setGalleryError("");
    const previous = galleries;
    setGalleries((prev) => prev.map((g) => (g.id === id ? { ...g, featuredHome: next } : g)));
    const res = await fetch(`/api/galleries/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ featuredHome: next }),
    });
    if (!res.ok) {
      setGalleries(previous);
      const d = await res.json().catch(() => null);
      setGalleryError(
        typeof d?.error === "string" ? d.error : "Impossible de mettre à jour la sélection."
      );
    }
  }

  function moveSection(index: number, direction: -1 | 1) {
    setSections((prev) => {
      const next = [...prev];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function toggleSection(index: number) {
    setSections((prev) => prev.map((s, i) => (i === index ? { ...s, enabled: !s.enabled } : s)));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        siteSections: sections.map((s) => ({ key: s.key, enabled: s.enabled })),
      }),
    });
    setLoading(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  const sectionLabels: Record<StudioSectionKey, string> = {
    hero: t("website.sectionHero"),
    portfolioPreview: t("website.sectionPortfolioPreview"),
    testimonials: t("website.sectionTestimonials"),
    about: t("website.sectionAbout"),
    services: t("website.sectionServices"),
    contactCta: t("website.sectionContactCta"),
  };

  return (
    <div className="max-w-5xl">
      <h1 className="font-serif text-2xl font-semibold">{t("website.title")}</h1>
      {studioSlug && (
        <p className="mt-1 text-sm text-gray-500">
          {t("website.publicUrl")} : <span className="font-mono">/s/{studioSlug}</span>
        </p>
      )}

      {/* Redesign en cartes sectionnées (03/08/2026, demande d'Adriel), même esprit que
          Paramètres > Profil du studio : un long formulaire vertical à base de <fieldset>
          devient trois cartes avec en-tête, plus faciles à scanner. Champs/comportement
          inchangés. */}
      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        {/* Choisir un template (30/12/2026, Phase 2 du chantier CMS site vitrine) :
            applique un préréglage ordre + habillage visuel léger (voir TEMPLATE_STYLES
            dans la page publique) sans jamais toucher au texte déjà saisi. Enregistre
            immediatement au clic -- voir handleSelectTemplate -- independamment du bouton
            "Enregistrer" du formulaire. */}
        <section className="card space-y-3">
          <h2 className="font-serif text-base font-semibold text-gray-900">{t("website.templateSection")}</h2>
          <p className="text-sm text-gray-500">{t("website.templateHint")}</p>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_1fr]">
            {/* Aperçu à gauche (retour d'Adriel, 30/12/2026) -- suit la souris (survol d'un
                template dans la liste à droite) sans rien enregistrer tant que
                "Sélectionner" n'a pas été cliqué. */}
            <div className="lg:sticky lg:top-4 lg:self-start">
              <TemplatePreview
                templateId={previewTemplateId}
                studioName={studioDisplayName}
                brandColor={studioBrandColor}
                heroStyle={previewTemplateId === templateId ? heroStyle : undefined}
                portfolioStyle={previewTemplateId === templateId ? portfolioStyle : undefined}
                aboutLayout={previewTemplateId === templateId ? aboutLayout : undefined}
              />
            </div>
            <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
              {STUDIO_TEMPLATE_IDS.map((id) => {
                const active = templateId === id;
                return (
                  <div
                    key={id}
                    onMouseEnter={() => setPreviewTemplateId(id)}
                    className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${
                      active ? "border-gray-900" : "border-gray-200"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-gray-900">{STUDIO_TEMPLATES[id].name}</div>
                    </div>
                    <button
                      type="button"
                      disabled={active || templateSaving !== null}
                      onClick={() => {
                        setPreviewTemplateId(id);
                        handleSelectTemplate(id);
                      }}
                      className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-medium ${
                        active
                          ? "bg-gray-900 text-white"
                          : "border border-gray-300 text-gray-700 hover:border-gray-900 hover:text-gray-900"
                      } disabled:opacity-60`}
                    >
                      {templateSaving === id
                        ? t("common.saving")
                        : active
                          ? t("website.templateSelected")
                          : t("website.templateSelect")}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Disposition de la page (29/12/2026) : reorder + activer/desactiver chaque
            section de la page d'accueil, meme principe que le reordonnancement des sets
            de galerie (boutons haut/bas) plutot qu'un glisser-deposer, pour rester simple
            en v1. */}
        <section className="card space-y-3">
          <h2 className="font-serif text-base font-semibold text-gray-900">{t("website.layoutSection")}</h2>
          <p className="text-sm text-gray-500">{t("website.layoutHint")}</p>
          <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
            {sections.map((s, i) => (
              <li key={s.key} className="flex items-center gap-3 px-3 py-2">
                <div className="flex flex-col">
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => moveSection(i, -1)}
                    aria-label="up"
                    className="text-gray-400 hover:text-gray-700 disabled:opacity-30"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    disabled={i === sections.length - 1}
                    onClick={() => moveSection(i, 1)}
                    aria-label="down"
                    className="text-gray-400 hover:text-gray-700 disabled:opacity-30"
                  >
                    ▼
                  </button>
                </div>
                <span className={`flex-1 text-sm ${s.enabled ? "text-gray-900" : "text-gray-400"}`}>
                  {sectionLabels[s.key]}
                </span>
                <label className="relative inline-flex cursor-pointer items-center">
                  <input
                    type="checkbox"
                    checked={s.enabled}
                    onChange={() => toggleSection(i)}
                    className="peer sr-only"
                  />
                  <div className="peer h-5 w-9 rounded-full bg-gray-200 transition-colors after:absolute after:left-[2px] after:top-[2px] after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-all after:content-[''] peer-checked:bg-gray-900 peer-checked:after:translate-x-4" />
                </label>
              </li>
            ))}
          </ul>
        </section>

        <section className="card space-y-3">
          <h2 className="font-serif text-base font-semibold text-gray-900">{t("website.homeSection")}</h2>
          <input
            placeholder={t("website.heroTitle")}
            className="input w-full"
            value={form.heroTitle}
            onChange={(e) => setForm({ ...form, heroTitle: e.target.value })}
          />
          <input
            placeholder={t("website.heroSubtitle")}
            className="input w-full"
            value={form.heroSubtitle}
            onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
          />
          {/* Type de carrousel (31/12/2026, retour d'Adriel : "tu choisis le type de
              carrousel que tu veux") -- indépendant du template choisi plus haut,
              s'enregistre immédiatement. */}
          <div>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-gray-500">
              Type de carrousel
            </p>
            <div className="flex flex-wrap gap-2">
              {HERO_STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={blockStyleSaving !== null}
                  onClick={() => handleSetHeroStyle(opt.value)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium disabled:opacity-60 ${
                    heroStyle === opt.value
                      ? "bg-gray-900 text-white"
                      : "border border-gray-300 text-gray-700 hover:border-gray-900 hover:text-gray-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="card space-y-3">
          <h2 className="font-serif text-base font-semibold text-gray-900">{t("website.aboutSection")}</h2>
          <input
            placeholder={t("website.aboutTitle")}
            className="input w-full"
            value={form.aboutTitle}
            onChange={(e) => setForm({ ...form, aboutTitle: e.target.value })}
          />
          <RichTextEditor
            value={form.aboutBody}
            onChange={(html) => setForm({ ...form, aboutBody: html })}
            placeholder={t("website.aboutBody")}
            minHeightClassName="min-h-[160px]"
          />
          {/* Mise en page "à propos" (31/12/2026, retour d'Adriel : "est-ce que le texte
              doit être à droite et l'image à gauche, ou l'image à gauche, le texte à
              droite") -- indépendant du template, s'enregistre immédiatement. */}
          <div>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-gray-500">
              Mise en page
            </p>
            <div className="flex flex-wrap gap-2">
              {ABOUT_LAYOUT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={blockStyleSaving !== null}
                  onClick={() => handleSetAboutLayout(opt.value)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium disabled:opacity-60 ${
                    aboutLayout === opt.value
                      ? "bg-gray-900 text-white"
                      : "border border-gray-300 text-gray-700 hover:border-gray-900 hover:text-gray-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Portfolio (31/12/2026, retour d'Adriel : "tu sélectionnes les portfolios que tu
            veux que ça ajoute... il y a plusieurs types de représentations, tu choisis le
            type") -- style de grille indépendant du template + sélection des galeries
            vraiment affichées sur l'accueil (réutilise Gallery.featuredHome, déjà existant
            dans Dashboard > Galeries, icône maison). */}
        <section className="card space-y-3">
          <h2 className="font-serif text-base font-semibold text-gray-900">{t("website.sectionPortfolioPreview")}</h2>
          <div>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-gray-500">
              Type de présentation
            </p>
            <div className="flex flex-wrap gap-2">
              {PORTFOLIO_STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={blockStyleSaving !== null}
                  onClick={() => handleSetPortfolioStyle(opt.value)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium disabled:opacity-60 ${
                    portfolioStyle === opt.value
                      ? "bg-gray-900 text-white"
                      : "border border-gray-300 text-gray-700 hover:border-gray-900 hover:text-gray-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-gray-500">
              Sélectionnez vos portfolios (3 maximum)
            </p>
            {galleryError && <p className="mb-1.5 text-xs text-red-600">{galleryError}</p>}
            {galleriesLoading ? (
              <p className="text-sm text-gray-400">Chargement…</p>
            ) : galleries.length === 0 ? (
              <p className="text-sm text-gray-400">Aucune galerie pour le moment.</p>
            ) : (
              <ul className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-1">
                {galleries.map((g) => {
                  const atMax = !g.featuredHome && galleries.filter((x) => x.featuredHome).length >= FEATURED_HOME_MAX;
                  return (
                    <li key={g.id}>
                      <label
                        className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-sm ${
                          atMax ? "text-gray-300" : "text-gray-800 hover:bg-gray-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={g.featuredHome}
                          disabled={atMax}
                          onChange={(e) => toggleFeaturedHome(g.id, e.target.checked)}
                          className="h-4 w-4 rounded border-gray-300"
                        />
                        <span className="truncate">{g.title}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section className="card space-y-3">
          <h2 className="font-serif text-base font-semibold text-gray-900">{t("website.contactSection")}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              placeholder={t("website.contactEmail")}
              className="input w-full"
              value={form.contactEmail}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
            />
            <input
              placeholder={t("website.contactPhone")}
              className="input w-full"
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
            />
            <input
              placeholder={t("website.instagram")}
              className="input w-full"
              value={form.instagramUrl}
              onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
            />
            <input
              placeholder={t("website.facebook")}
              className="input w-full"
              value={form.facebookUrl}
              onChange={(e) => setForm({ ...form, facebookUrl: e.target.value })}
            />
          </div>
        </section>

        {/* Appel a l'action / contact (29/12/2026) : jusqu'ici contactEmail/contactPhone
            n'etaient affiches nulle part sur la page publique. Cette carte alimente la
            nouvelle section "contactCta" de la page d'accueil (voir Page.sections) ; des
            valeurs par defaut raisonnables s'appliquent cote public si ces champs restent
            vides (voir page.tsx du site vitrine). */}
        <section className="card space-y-3">
          <h2 className="font-serif text-base font-semibold text-gray-900">{t("website.sectionContactCta")}</h2>
          <input
            placeholder={t("website.ctaTitle")}
            className="input w-full"
            value={form.ctaTitle}
            onChange={(e) => setForm({ ...form, ctaTitle: e.target.value })}
          />
          <input
            placeholder={t("website.ctaSubtitle")}
            className="input w-full"
            value={form.ctaSubtitle}
            onChange={(e) => setForm({ ...form, ctaSubtitle: e.target.value })}
          />
          <input
            placeholder={t("website.ctaButtonLabel")}
            className="input w-full"
            value={form.ctaButtonLabel}
            onChange={(e) => setForm({ ...form, ctaButtonLabel: e.target.value })}
          />
        </section>

        <div>
          <button type="submit" disabled={loading} className="btn-primary">
            {loading ? t("common.saving") : t("common.save")}
          </button>
          {saved && <span className="ml-3 text-sm text-green-600">{t("common.saved")}</span>}
        </div>
      </form>
    </div>
  );
}
