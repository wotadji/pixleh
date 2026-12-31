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
import { BannerCropModal } from "@/components/studio/BannerCropModal";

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

// Carrousel (31/12/2026) -- rapatrié depuis Dashboard > Paramètres (retour d'Adriel : "le
// carrousel qui est dans paramètres, il faut ramener ça dans vitrine") : la gestion des
// slides (texte + image) est un réglage du site vitrine, pas un réglage de compte, mieux à
// sa place ici à côté du choix du type de carrousel. Stocké à part dans StudioSettings
// (studio.settings.carouselSlides), pas dans Page.sections comme le reste -- comportement
// de stockage inchangé, seule l'UI change d'écran.
interface CarouselSlideDTO {
  id: string;
  text: string;
  imageUrl: string | null;
}

function makeSlideId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `slide-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

type WebsiteSection = "template" | "hero" | "about" | "portfolio" | "layout" | "contact" | "cta";

function SectionChevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 7.5 10 12.5 15 7.5" />
    </svg>
  );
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
  const [draftGalleryCount, setDraftGalleryCount] = useState(0);
  const FEATURED_HOME_MAX = 3;
  const [carouselSlides, setCarouselSlides] = useState<CarouselSlideDTO[]>([]);
  const [carouselUploadingId, setCarouselUploadingId] = useState<string | null>(null);
  const [carouselSaving, setCarouselSaving] = useState(false);
  const [carouselSaved, setCarouselSaved] = useState(false);
  const [carouselError, setCarouselError] = useState<string | null>(null);
  const [carouselCropTarget, setCarouselCropTarget] = useState<{ slideId: string; file: File } | null>(null);
  const [openSection, setOpenSection] = useState<WebsiteSection>("template");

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
    setCarouselSlides(
      Array.isArray((settings as { carouselSlides?: unknown }).carouselSlides)
        ? ((settings as { carouselSlides?: CarouselSlideDTO[] }).carouselSlides as CarouselSlideDTO[])
        : []
    );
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
          // Seule une galerie PUBLIÉE peut apparaître sur la page publique (voir
          // portfolioWhere dans s/[studioSlug]/page.tsx) -- cocher une galerie encore en
          // brouillon ici semblait "ne rien faire" (bug remonté par Adriel, 31/12/2026) :
          // en réalité la case se cochait bien, mais la galerie restait invisible côté
          // public à cause de ce filtre. On ne propose donc que les galeries publiées, avec
          // un message explicite pour les autres.
          const all: Array<{ id: string; title: string; featuredHome: boolean; status: string }> =
            d.galleries.map((g: { id: string; title: string; featuredHome: boolean; status: string }) => ({
              id: g.id,
              title: g.title,
              featuredHome: g.featuredHome,
              status: g.status,
            }));
          setGalleries(all.filter((g) => g.status === "PUBLISHED"));
          setDraftGalleryCount(all.filter((g) => g.status !== "PUBLISHED").length);
        }
      })
      .finally(() => setGalleriesLoading(false));
  }

  function addCarouselSlide() {
    setCarouselSlides((slides) => [...slides, { id: makeSlideId(), text: "", imageUrl: null }]);
  }

  function updateCarouselSlideText(id: string, text: string) {
    setCarouselSlides((slides) => slides.map((s) => (s.id === id ? { ...s, text } : s)));
  }

  function removeCarouselSlide(id: string) {
    setCarouselSlides((slides) => slides.filter((s) => s.id !== id));
    fetch(`/api/settings/carousel-image/${id}`, { method: "DELETE" }).catch(() => {});
  }

  function moveCarouselSlide(id: string, direction: -1 | 1) {
    setCarouselSlides((slides) => {
      const index = slides.findIndex((s) => s.id === id);
      const target = index + direction;
      if (index === -1 || target < 0 || target >= slides.length) return slides;
      const next = [...slides];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function uploadCarouselSlideImage(id: string, file: Blob) {
    setCarouselUploadingId(id);
    setCarouselError(null);
    try {
      const formData = new FormData();
      formData.append("file", file, "slide.jpg");
      const res = await fetch(`/api/settings/carousel-image/${id}`, { method: "POST", body: formData });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCarouselError(data?.error ? String(data.error) : `Erreur ${res.status}`);
        return;
      }
      setCarouselSlides((slides) => slides.map((s) => (s.id === id ? { ...s, imageUrl: data.imageUrl } : s)));
    } catch {
      setCarouselError("Serveur injoignable.");
    } finally {
      setCarouselUploadingId(null);
    }
  }

  async function saveCarousel() {
    setCarouselError(null);
    setCarouselSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ carouselSlides }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setCarouselError(data?.error ? String(data.error) : `Erreur ${res.status}`);
        return;
      }
      setCarouselSaved(true);
      setTimeout(() => setCarouselSaved(false), 2000);
    } catch {
      setCarouselError("Serveur injoignable.");
    } finally {
      setCarouselSaving(false);
    }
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

  const publishedCount = galleries.length;
  const featuredCount = galleries.filter((g) => g.featuredHome).length;

  function toggleOpen(key: WebsiteSection) {
    setOpenSection((prev) => (prev === key ? ("" as WebsiteSection) : key));
  }

  return (
    <div className="max-w-6xl">
      <h1 className="font-serif text-2xl font-semibold">{t("website.title")}</h1>
      {studioSlug && (
        <p className="mt-1 text-sm text-gray-500">
          {t("website.publicUrl")} : <span className="font-mono">/s/{studioSlug}</span>
        </p>
      )}

      {/* Refonte editeur "a la WordPress" (31/12/2026, retour d'Adriel : "tout est sur le
          cote droit, il n'y a rien sur le cote gauche... je veux qu'a gauche tu aies tous
          ces parametres [l'apercu], et a droite un sous-menu : quand tu cliques sur
          en-tete ou carrousel, tu as deja le type de carrousel, automatiquement tu as
          l'apercu sur ton template") -- apercu a gauche, fixe (sticky) et toujours
          synchronise avec le template + les styles par bloc actuellement enregistres ;
          a droite, un menu de sections depliables (accordeon, une seule ouverte a la
          fois), chaque section exposant son propre sous-menu de styles qui s'applique
          immediatement et se reflete aussitot dans l'apercu. */}
      <form onSubmit={handleSubmit} className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr] lg:items-start">
        {/* Apercu -- occupe tout le cote gauche, toujours visible en scrollant a droite. */}
        <div className="lg:sticky lg:top-4 space-y-3">
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="flex items-center gap-1.5 border-b border-gray-100 bg-gray-50 px-3 py-2">
              <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
              <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
              <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
              <span className="ml-2 truncate rounded border border-gray-200 bg-white px-2 py-0.5 font-mono text-[11px] text-gray-500">
                /s/{studioSlug || "…"}
              </span>
            </div>
            <TemplatePreview
              templateId={previewTemplateId}
              studioName={studioDisplayName}
              brandColor={studioBrandColor}
              heroStyle={previewTemplateId === templateId ? heroStyle : undefined}
              portfolioStyle={previewTemplateId === templateId ? portfolioStyle : undefined}
              aboutLayout={previewTemplateId === templateId ? aboutLayout : undefined}
            />
          </div>
          <p className="text-xs text-gray-400">
            Apercu schematique — se met a jour automatiquement avec vos choix a droite.
          </p>
          {studioSlug && (
            <a
              href={`/s/${studioSlug}`}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary inline-block text-xs"
            >
              Voir la page publique ↗
            </a>
          )}
        </div>

        {/* Menu de sections, a droite. */}
        <div className="space-y-3">
          {/* 1. Template */}
          <section className="card">
            <button
              type="button"
              onClick={() => toggleOpen("template")}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <div>
                <h2 className="font-serif text-base font-semibold text-gray-900">{t("website.templateSection")}</h2>
                <p className="text-xs text-gray-500">{STUDIO_TEMPLATES[templateId].name}</p>
              </div>
              <SectionChevron open={openSection === "template"} />
            </button>
            {openSection === "template" && (
              <div className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-1">
                <p className="mb-1 text-sm text-gray-500">{t("website.templateHint")}</p>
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
                      <div className="min-w-0 text-sm font-semibold text-gray-900">{STUDIO_TEMPLATES[id].name}</div>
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
            )}
          </section>

          {/* 2. En-tete & carrousel -- regroupe le texte du hero, le choix du type de
              carrousel et la gestion des slides (rapatriee de Parametres), puisque les
              trois reglages ne font qu'un seul bloc visuel de la page publique. */}
          <section className="card">
            <button
              type="button"
              onClick={() => toggleOpen("hero")}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <div>
                <h2 className="font-serif text-base font-semibold text-gray-900">En-tête &amp; carrousel</h2>
                <p className="text-xs text-gray-500">
                  {HERO_STYLE_OPTIONS.find((o) => o.value === heroStyle)?.label}
                </p>
              </div>
              <SectionChevron open={openSection === "hero"} />
            </button>
            {openSection === "hero" && (
              <div className="mt-3 space-y-4">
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

                <div className="border-t border-gray-100 pt-4">
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">
                    Photos du carrousel
                  </p>
                  {carouselSlides.length === 0 && (
                    <p className="text-sm text-gray-500">{t("settings.carouselEmpty")}</p>
                  )}
                  <div className="space-y-3">
                    {carouselSlides.map((slide, index) => (
                      <div key={slide.id} className="flex gap-3 rounded-lg border border-gray-200 p-3">
                        <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded bg-gray-100">
                          {slide.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={slide.imageUrl} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-xs text-gray-400">
                              {t("settings.carouselBackgroundLabel")}
                            </div>
                          )}
                        </div>
                        <div className="flex-1 space-y-2">
                          <input
                            type="text"
                            className="input w-full text-sm"
                            placeholder={t("settings.carouselTextPlaceholder")}
                            value={slide.text}
                            onChange={(e) => updateCarouselSlideText(slide.id, e.target.value)}
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="btn-secondary cursor-pointer text-xs">
                              {carouselUploadingId === slide.id
                                ? t("settings.carouselUploading")
                                : t("settings.carouselUpload")}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                disabled={carouselUploadingId === slide.id}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) setCarouselCropTarget({ slideId: slide.id, file });
                                  e.target.value = "";
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => moveCarouselSlide(slide.id, -1)}
                              disabled={index === 0}
                              className="rounded border border-gray-200 px-2 py-1 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-30"
                              aria-label="Monter"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              onClick={() => moveCarouselSlide(slide.id, 1)}
                              disabled={index === carouselSlides.length - 1}
                              className="rounded border border-gray-200 px-2 py-1 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-30"
                              aria-label="Descendre"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              onClick={() => removeCarouselSlide(slide.id)}
                              className="ml-auto rounded border border-red-500 px-2.5 py-1 text-xs uppercase tracking-wide text-red-600 hover:bg-red-50"
                            >
                              {t("settings.carouselRemoveSlide")}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <button type="button" onClick={addCarouselSlide} className="btn-secondary text-sm">
                      {t("settings.carouselAddSlide")}
                    </button>
                    <button
                      type="button"
                      onClick={saveCarousel}
                      disabled={carouselSaving}
                      className="btn-primary text-sm"
                    >
                      {carouselSaving ? t("common.saving") : t("common.save")}
                    </button>
                    {carouselSaved && <span className="text-sm text-green-600">{t("common.saved")}</span>}
                    {carouselError && <span className="text-sm text-red-600">{carouselError}</span>}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* 3. A propos */}
          <section className="card">
            <button
              type="button"
              onClick={() => toggleOpen("about")}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <div>
                <h2 className="font-serif text-base font-semibold text-gray-900">{t("website.aboutSection")}</h2>
                <p className="text-xs text-gray-500">
                  {ABOUT_LAYOUT_OPTIONS.find((o) => o.value === aboutLayout)?.label}
                </p>
              </div>
              <SectionChevron open={openSection === "about"} />
            </button>
            {openSection === "about" && (
              <div className="mt-3 space-y-3">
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
              </div>
            )}
          </section>

          {/* 4. Portfolio */}
          <section className="card">
            <button
              type="button"
              onClick={() => toggleOpen("portfolio")}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <div>
                <h2 className="font-serif text-base font-semibold text-gray-900">
                  {t("website.sectionPortfolioPreview")}
                </h2>
                <p className="text-xs text-gray-500">
                  {PORTFOLIO_STYLE_OPTIONS.find((o) => o.value === portfolioStyle)?.label} · {featuredCount}/
                  {FEATURED_HOME_MAX} galerie(s)
                </p>
              </div>
              <SectionChevron open={openSection === "portfolio"} />
            </button>
            {openSection === "portfolio" && (
              <div className="mt-3 space-y-4">
                <div>
                  <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-gray-500">
                    Type de presentation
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
                    Selectionnez vos portfolios ({FEATURED_HOME_MAX} maximum)
                  </p>
                  {galleryError && <p className="mb-1.5 text-xs text-red-600">{galleryError}</p>}
                  {galleriesLoading ? (
                    <p className="text-sm text-gray-400">Chargement…</p>
                  ) : publishedCount === 0 ? (
                    <p className="text-sm text-gray-400">
                      Aucune galerie publiée pour le moment — publiez-en une depuis Dashboard &gt; Galeries
                      pour pouvoir la sélectionner ici.
                    </p>
                  ) : (
                    <ul className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-1">
                      {galleries.map((g) => {
                        const atMax = !g.featuredHome && featuredCount >= FEATURED_HOME_MAX;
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
                  {draftGalleryCount > 0 && (
                    <p className="mt-1.5 text-xs text-gray-400">
                      {draftGalleryCount} galerie(s) en brouillon non affichee(s) ici — seules les galeries
                      publiees peuvent apparaitre sur la page d&apos;accueil.
                    </p>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* 5. Disposition de la page */}
          <section className="card">
            <button
              type="button"
              onClick={() => toggleOpen("layout")}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <h2 className="font-serif text-base font-semibold text-gray-900">{t("website.layoutSection")}</h2>
              <SectionChevron open={openSection === "layout"} />
            </button>
            {openSection === "layout" && (
              <div className="mt-3 space-y-3">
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
              </div>
            )}
          </section>

          {/* 6. Contact & reseaux */}
          <section className="card">
            <button
              type="button"
              onClick={() => toggleOpen("contact")}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <h2 className="font-serif text-base font-semibold text-gray-900">{t("website.contactSection")}</h2>
              <SectionChevron open={openSection === "contact"} />
            </button>
            {openSection === "contact" && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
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
            )}
          </section>

          {/* 7. Appel a l'action */}
          <section className="card">
            <button
              type="button"
              onClick={() => toggleOpen("cta")}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <h2 className="font-serif text-base font-semibold text-gray-900">{t("website.sectionContactCta")}</h2>
              <SectionChevron open={openSection === "cta"} />
            </button>
            {openSection === "cta" && (
              <div className="mt-3 space-y-3">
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
              </div>
            )}
          </section>

          <div>
            <button type="submit" disabled={loading} className="btn-primary">
              {loading ? t("common.saving") : t("common.save")}
            </button>
            {saved && <span className="ml-3 text-sm text-green-600">{t("common.saved")}</span>}
          </div>
        </div>
      </form>

      {carouselCropTarget && (
        <BannerCropModal
          file={carouselCropTarget.file}
          onCancel={() => setCarouselCropTarget(null)}
          onConfirm={(blob) => {
            const { slideId } = carouselCropTarget;
            setCarouselCropTarget(null);
            uploadCarouselSlideImage(slideId, blob);
          }}
          t={t}
        />
      )}
    </div>
  );
}
