"use client";

import {
  STUDIO_TEMPLATES,
  type StudioSectionKey,
  type StudioTemplateId,
  type StudioLayoutVariant,
  type StudioAboutLayout,
} from "@/lib/studioSitePage";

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

function getCompactStyles(layoutVariant: StudioLayoutVariant, brandColor?: string | null): CompactStyle {
  switch (layoutVariant) {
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
    case "gallery":
      return {
        heading: "font-sans font-normal tracking-wide text-gray-900",
        ctaSection: "bg-white",
        ctaTitle: "font-sans font-normal tracking-wide text-gray-900",
        ctaButton: "border border-gray-300 text-gray-700",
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
  heroStyle,
  portfolioStyle,
  aboutLayout,
}: {
  templateId: StudioTemplateId;
  studioName?: string;
  brandColor?: string | null;
  /** Surcharge indépendante par bloc (31/12/2026, retour d'Adriel : "je veux choisir
   * moi-même le type de carrousel, le type d'à propos...") -- si fournie, prime sur le
   * `layoutVariant` du template pour CE bloc seulement, pour que l'aperçu ne mente jamais
   * sur le rendu réel même quand un bloc a été personnalisé indépendamment du template
   * affiché. Omis (hors survol d'un autre template dans la liste) : retombe sur le
   * layoutVariant du template. */
  heroStyle?: StudioLayoutVariant;
  portfolioStyle?: StudioLayoutVariant;
  aboutLayout?: StudioAboutLayout;
}) {
  const template = STUDIO_TEMPLATES[templateId];
  const layoutVariant = template.layoutVariant;
  const compact = getCompactStyles(layoutVariant, brandColor);
  const name = studioName?.trim() || "Votre studio";
  const effectiveHeroStyle = heroStyle ?? layoutVariant;
  const effectivePortfolioStyle = portfolioStyle ?? layoutVariant;
  const effectiveAboutFamily: StudioLayoutVariant =
    aboutLayout === "stacked"
      ? "editorial"
      : aboutLayout === "overlay"
        ? "bold"
        : aboutLayout === "textOnly"
          ? "minimal"
          : aboutLayout === "textLeft" || aboutLayout === "textRight"
            ? "classic"
            : layoutVariant;

  // Hero/portfolio/à-propos : une structure différente par template (30/12/2026), reflet
  // compact des vraies variantes de HeroCarousel/PortfolioGrid/page.tsx — l'aperçu ne doit
  // pas montrer le même bloc générique pour les 4 templates.
  let heroPreview: React.ReactNode;
  if (layoutVariant === "editorial") {
    heroPreview = (
      <div className="flex h-36 w-full overflow-hidden">
        <div className="flex w-1/2 items-center bg-white p-3">
          <span className={`text-xs ${compact.heading}`}>Votre titre ici</span>
        </div>
        <div className="relative w-1/2 bg-gray-200">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={PREVIEW_IMAGES.hero} alt="" className="h-full w-full object-cover" />
        </div>
      </div>
    );
  } else if (layoutVariant === "minimal" || layoutVariant === "gallery") {
    heroPreview = (
      <div className="bg-white px-4 pb-4 pt-5 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PREVIEW_IMAGES.hero} alt="" className="mx-auto aspect-[4/3] w-2/3 rounded object-cover" />
        <div className={`mt-3 text-[10px] ${compact.heading}`}>Votre titre ici</div>
      </div>
    );
  } else {
    heroPreview = (
      <div className="relative h-36 w-full overflow-hidden bg-gray-200">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PREVIEW_IMAGES.hero} alt="" className="h-full w-full object-cover" />
        <div
          className={`absolute inset-0 flex bg-black/25 px-4 ${
            layoutVariant === "bold" ? "items-center justify-center text-center" : "items-center justify-start text-left"
          }`}
        >
          <span className={`text-sm ${compact.heading}`}>Votre titre ici</span>
        </div>
      </div>
    );
  }

  let portfolioPreviewBlock: React.ReactNode;
  if (layoutVariant === "editorial") {
    portfolioPreviewBlock = (
      <div className="bg-white p-1.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PREVIEW_IMAGES.portfolio[0]} alt="" className="aspect-[21/9] w-full rounded-sm object-cover" />
        <div className="mt-1 grid grid-cols-2 gap-0.5">
          {PREVIEW_IMAGES.portfolio.slice(1).map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={src} alt="" className="aspect-square w-full rounded-sm object-cover" />
          ))}
        </div>
      </div>
    );
  } else if (layoutVariant === "bold") {
    portfolioPreviewBlock = (
      <div className="bg-white p-1.5">
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={PREVIEW_IMAGES.portfolio[0]} alt="" className="aspect-[16/7] w-full rounded-sm object-cover" />
          <div className="absolute inset-0 rounded-sm bg-gradient-to-t from-black/60 to-transparent" />
          <span className="absolute bottom-1 left-2 text-[8px] font-black uppercase text-white">Galerie</span>
        </div>
        <div className="mt-1 grid grid-cols-2 gap-0.5">
          {PREVIEW_IMAGES.portfolio.slice(1).map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={src} alt="" className="aspect-square w-full rounded-sm object-cover" />
          ))}
        </div>
      </div>
    );
  } else if (layoutVariant === "minimal" || layoutVariant === "gallery") {
    portfolioPreviewBlock = (
      <div className="bg-white px-4 py-3">
        <div className="grid grid-cols-3 gap-2">
          {PREVIEW_IMAGES.portfolio.map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={src} alt="" className="aspect-[3/4] w-full object-cover" />
          ))}
        </div>
      </div>
    );
  } else {
    portfolioPreviewBlock = (
      <div className="grid grid-cols-3 gap-0.5 bg-white p-1.5">
        {PREVIEW_IMAGES.portfolio.map((src) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={src} src={src} alt="" className="aspect-square w-full rounded-sm object-cover" />
        ))}
      </div>
    );
  }

  let aboutPreview: React.ReactNode;
  if (layoutVariant === "editorial") {
    aboutPreview = (
      <div className="bg-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PREVIEW_IMAGES.about} alt="" className="aspect-[21/9] w-full object-cover" />
        <div className="space-y-1.5 px-3 py-3 text-center">
          <div className={`text-xs ${compact.heading}`}>Pourquoi nous choisir ?</div>
          <div className="mx-auto h-1 w-4/5 rounded bg-gray-200" />
        </div>
      </div>
    );
  } else if (layoutVariant === "bold") {
    aboutPreview = (
      <div className="relative bg-gray-900 px-3 py-6 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PREVIEW_IMAGES.about} alt="" className="absolute inset-0 h-full w-full object-cover opacity-50" />
        <div className="relative space-y-1.5">
          <div className={`text-xs ${compact.heading}`}>Pourquoi nous choisir ?</div>
          <div className="mx-auto h-1 w-4/5 rounded bg-white/30" />
        </div>
      </div>
    );
  } else if (layoutVariant === "minimal" || layoutVariant === "gallery") {
    aboutPreview = (
      <div className="bg-white px-4 py-5 text-center">
        <div className={`text-xs ${compact.heading}`}>Pourquoi nous choisir ?</div>
        <div className="mx-auto mt-2 h-1 w-3/4 rounded bg-gray-200" />
      </div>
    );
  } else {
    aboutPreview = (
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
    );
  }

  const sectionRenderers: Record<StudioSectionKey, React.ReactNode> = {
    hero: heroPreview,
    portfolioPreview: portfolioPreviewBlock,
    about: aboutPreview,
    testimonials: (
      <div className="bg-white px-3 py-4">
        <div className={`mb-2 text-center text-xs ${compact.heading}`}>Témoignages</div>
        <div className="grid grid-cols-2 gap-2">
          {["« Un vrai talent, à l'écoute. »", "« Des photos magnifiques ! »"].map((quote) => (
            <div key={quote} className="rounded border border-gray-100 p-2 text-[8px] italic text-gray-500">
              {quote}
            </div>
          ))}
        </div>
      </div>
    ),
    services: (
      <div className="bg-white px-3 py-4">
        <div className={`mb-2 text-center text-xs ${compact.heading}`}>Services</div>
        <div className="grid grid-cols-2 gap-2">
          {["Mariage", "Portrait"].map((label) => (
            <div key={label} className="rounded border border-gray-100 p-2 text-center text-[9px] font-medium text-gray-700">
              {label}
            </div>
          ))}
        </div>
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
