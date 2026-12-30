"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { PageSpinner } from "@/components/ui/Spinner";
import {
  DEFAULT_STUDIO_SECTIONS,
  STUDIO_TEMPLATE_IDS,
  type StudioPageSection,
  type StudioSectionKey,
  type StudioTemplateId,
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
  const [templateId, setTemplateId] = useState<StudioTemplateId>("classic");
  // Template actuellement affiché dans l'aperçu (survol/sélection) -- distinct de
  // `templateId`, qui est le template réellement enregistré : survoler un template dans la
  // liste met à jour l'aperçu sans rien enregistrer tant qu'on ne clique pas "Sélectionner".
  const [previewTemplateId, setPreviewTemplateId] = useState<StudioTemplateId>("classic");
  const [templateSaving, setTemplateSaving] = useState<StudioTemplateId | null>(null);
  const [studioSlug, setStudioSlug] = useState("");
  const [studioDisplayName, setStudioDisplayName] = useState("");
  const [studioBrandColor, setStudioBrandColor] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);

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

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then(applyLoadedData)
      .finally(() => setPageLoading(false));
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
              />
            </div>
            <div className="space-y-2">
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
                      <div className="text-sm font-semibold text-gray-900">{t(`website.template.${id}.name`)}</div>
                      <p className="mt-0.5 text-xs text-gray-500">{t(`website.template.${id}.description`)}</p>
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
