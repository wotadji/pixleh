"use client";

import { STUDIO_TEMPLATES, type StudioSectionKey, type StudioTemplateId } from "@/lib/studioSitePage";

/**
 * Aperçu miniature d'un template dans Dashboard > Site vitrine > Choisir un template
 * (30/12/2026, retour d'Adriel : "pourquoi ne pas avoir à gauche l'aperçu et mettre des
 * images pour matérialiser les blocs à changer", en référence aux sites de démo
 * concurrents envoyés). Rejoue les mêmes 4 sections et le même ORDRE que la vraie page
 * publique (voir STUDIO_TEMPLATES dans src/lib/studioSitePage.ts), avec des images
 * d'ambiance génériques (public/template-previews/, générées localement — pas de vraie
 * photo d'un tiers) pour matérialiser chaque bloc plutôt que des rectangles gris.
 *
 * Ce n'est volontairement PAS un rendu pixel-perfect de la page publique (pas de
 * transform:scale d'un DOM plein format) : juste une adaptation compacte qui reprend les
 * mêmes traits distinctifs par template (police, graisse, forme du bouton CTA) — voir
 * COMPACT_STYLES ci-dessous, à tenir à jour si TEMPLATE_VISUAL_STYLES change.
 */
const PREVIEW_IMAGES = {
  hero: "/template-previews/hero.jpg",
  portfolio: ["/template-previews/portfolio-1.jpg", "/template-previews/portfolio-2.jpg", "/template-previews/portfolio-3.jpg"],
  about: "/template-previews/about.jpg",
};

interface CompactStyle {
  heading: string;
  ctaSection: string;
  ctaTitle: string;
  ctaButton: string;
  ctaButtonStyle?: React.CSSProperties;
}

function getCompactStyles(templateId: StudioTemplateId, brandColor?: string | null): CompactStyle {
  switch (templateId) {
    case "editorial":
      return {
        heading: "font-serif font-normal tracking-wide text-gray-900",
        ctaSection: "bg-white",
        ctaTitle: "font-serif font-normal tracking-wide text-gray-900",
        ctaButton: "border-b border-gray-900 pb-0.5 text-gray-900",
      };
    case "bold":
      return {
        heading: "font-sans font-black uppercase tracking-tight text-white",
        ctaSection: "bg-gray-900",
        ctaTitle: "font-sans font-black uppercase tracking-tight text-white",
        ctaButton: "rounded-sm text-white",
        ctaButtonStyle: { backgroundColor: brandColor || "#4f46e5" },
      };
    case "minimal":
      return {
        heading: "font-sans font-light tracking-wide text-gray-900",
        ctaSection: "bg-white",
        ctaTitle: "font-sans font-light tracking-wide text-gray-900",
        ctaButton: "rounded-full border border-gray-900 text-gray-900",
      };
    case "classic":
    default:
      return {
        heading: "font-serif font-bold text-gray-900",
        ctaSection: "bg-gray-50",
        ctaTitle: "font-serif font-bold text-gray-900",
        ctaButton: "rounded-full bg-gray-900 text-white",
      };
  }
}

export function TemplatePreview({
  templateId,
  studioName,
  brandColor,
}: {
  templateId: StudioTemplateId;
  studioName?: string;
  brandColor?: string | null;
}) {
  const template = STUDIO_TEMPLATES[templateId];
  const compact = getCompactStyles(templateId, brandColor);
  const name = studioName?.trim() || "Votre studio";

  const sectionRenderers: Record<StudioSectionKey, React.ReactNode> = {
    hero: (
      <div className="relative h-36 w-full overflow-hidden bg-gray-200">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PREVIEW_IMAGES.hero} alt="" className="h-full w-full object-cover" />
        <div className="absolute inset-0 flex items-center justify-center bg-black/25 px-4 text-center">
          <span className={`text-sm ${compact.heading}`}>Votre titre ici</span>
        </div>
      </div>
    ),
    portfolioPreview: (
      <div className="grid grid-cols-3 gap-0.5 bg-white p-1.5">
        {PREVIEW_IMAGES.portfolio.map((src) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={src} src={src} alt="" className="aspect-square w-full rounded-sm object-cover" />
        ))}
      </div>
    ),
    about: (
      <div className="grid grid-cols-2 gap-2 bg-white p-2.5">
        <div className="flex flex-col justify-center space-y-1.5">
          <div className={`text-xs ${compact.heading}`}>Pourquoi nous choisir ?</div>
          <div className="h-1 w-full rounded bg-gray-200" />
          <div className="h-1 w-5/6 rounded bg-gray-200" />
          <div className="h-1 w-4/6 rounded bg-gray-200" />
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PREVIEW_IMAGES.about} alt="" className="aspect-square w-full rounded-sm object-cover" />
      </div>
    ),
    contactCta: (
      <div className={`${compact.ctaSection} px-3 py-5 text-center`}>
        <div className={`text-xs ${compact.ctaTitle}`}>Envie de réserver une séance ?</div>
        <div
          className={`mt-2 inline-block px-3 py-1 text-[9px] font-medium uppercase tracking-wide ${compact.ctaButton}`}
          style={compact.ctaButtonStyle}
        >
          Me contacter
        </div>
      </div>
    ),
  };

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center gap-1.5 border-b border-gray-100 bg-gray-50 px-3 py-2">
        <span className="h-2 w-2 rounded-full bg-red-300" />
        <span className="h-2 w-2 rounded-full bg-amber-300" />
        <span className="h-2 w-2 rounded-full bg-green-300" />
        <span className="ml-2 truncate rounded bg-white px-2 py-0.5 text-[9px] text-gray-400 ring-1 ring-gray-200">
          pixleh.com/s/votre-studio
        </span>
      </div>
      <div className="flex items-center justify-between border-b border-gray-100 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <span className="h-4 w-4 shrink-0 rounded-full bg-gray-300" />
          <span className="truncate text-[10px] font-semibold text-gray-700">{name}</span>
        </div>
        <div className="flex shrink-0 gap-1">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="h-1 w-4 rounded bg-gray-200" />
          ))}
        </div>
      </div>
      <div className="max-h-[420px] overflow-y-auto">
        {template.sections
          .filter((s) => s.enabled)
          .map((s) => (
            <div key={s.key}>{sectionRenderers[s.key]}</div>
          ))}
      </div>
    </div>
  );
}
