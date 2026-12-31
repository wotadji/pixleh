import { Fragment } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { PortfolioGrid, type PortfolioGalleryItem } from "@/components/public-site/PortfolioGrid";
import { HeroCarousel, type HeroCarouselSlide } from "@/components/public-site/HeroCarousel";
import {
  normalizeStudioSiteConfig,
  getSectionData,
  STUDIO_TEMPLATES,
  TEMPLATE_VISUAL_STYLES,
  resolveHeroStyle,
  resolvePortfolioStyle,
  resolveAboutLayout,
} from "@/lib/studioSitePage";

export const dynamic = "force-dynamic";

export default async function PublicHomePage({ params }: { params: { studioSlug: string } }) {
  const studio = await prisma.studio.findUnique({
    where: { slug: params.studioSlug },
    include: {
      pages: { where: { slug: "", type: "HOME" } },
      settings: true,
    },
  });
  if (!studio) notFound();

  // Le portail public du studio ("Portfolio") ne montre que les galeries qui ont au moins
  // un set marqué "Portfolio" (Collection.visibility) — une galerie purement client ou
  // invité ne doit jamais apparaître ici, même publiée. Tant qu'aucun set n'a été créé,
  // c'est la visibilité par défaut choisie à la création de la galerie
  // (Gallery.defaultVisibility) qui gouverne à la place.
  const portfolioWhere = {
    studioId: studio.id,
    status: "PUBLISHED" as const,
    OR: [
      { collections: { some: { visibility: { has: "PORTFOLIO" as const } } } },
      { collections: { none: {} }, defaultVisibility: { has: "PORTFOLIO" as const } },
    ],
  };

  const teaserInclude = {
    // Pas de `take` ici : il faut pouvoir retrouver la photo choisie comme couverture
    // (coverPhotoId), pas juste la première par position — seuls id et updatedAt sont
    // nécessaires pour construire l'URL de la miniature.
    photos: { orderBy: { position: "asc" as const }, select: { id: true, updatedAt: true } },
  };

  // Aperçu limité à 3 galeries sur l'accueil (voir bouton "Voir le portfolio complet"
  // ci-dessous) — la liste complète, avec filtre par tag et pagination, vit sur
  // /s/[studioSlug]/portfolio. Les 3 galeries mises en avant (`featuredHome`, choisies par
  // le studio depuis /dashboard/galleries — icône "maison") priment ; si aucune n'a encore
  // été choisie (studio tout juste créé), on retombe sur les 3 plus récentes.
  let featuredGalleries = await prisma.gallery.findMany({
    where: { ...portfolioWhere, featuredHome: true },
    orderBy: { createdAt: "desc" },
    take: 3,
    include: teaserInclude,
  });
  if (featuredGalleries.length === 0) {
    featuredGalleries = await prisma.gallery.findMany({
      where: portfolioWhere,
      orderBy: { createdAt: "desc" },
      take: 3,
      include: teaserInclude,
    });
  }

  // Disposition + template de la page (chantier "CMS site vitrine photographe",
  // 29-30/12/2026). Voir src/lib/studioSitePage.ts : `normalizeStudioSiteConfig` retombe sur
  // l'ordre historique et le template "classic" (visuellement identique à l'ancien rendu
  // figé) tant que le studio n'a rien choisi depuis Dashboard > Site vitrine.
  const siteConfig = normalizeStudioSiteConfig(studio.pages[0]?.sections);
  const sections = siteConfig.sections;
  const heroData = getSectionData(sections, "hero");
  const ctaData = getSectionData(sections, "contactCta");
  const template = STUDIO_TEMPLATES[siteConfig.templateId];
  // Habillage visuel propre à chaque template (typographie des titres, style du bouton
  // d'appel à l'action) — volontairement léger en Phase 2 : seuls les titres de section et
  // le bouton CTA varient, pas une refonte complète de chaque bloc. "bold" réutilise la
  // couleur de marque du studio (déjà configurable dans Réglages) si elle est définie.
  // Habillage visuel du template choisi (voir TEMPLATE_VISUAL_STYLES dans
  // src/lib/studioSitePage.ts, partagé avec l'aperçu de l'éditeur pour que celui-ci ne
  // mente jamais sur le rendu réel) — "bold" se pare de la couleur de marque du studio si
  // elle est définie, sinon d'une couleur de repli.
  const style = TEMPLATE_VISUAL_STYLES[template.layoutVariant];
  const ctaButtonStyle: React.CSSProperties | undefined = style.ctaButtonDefaultColor
    ? { backgroundColor: studio.brandColor || style.ctaButtonDefaultColor }
    : undefined;
  // Style par bloc (31/12/2026, retour d'Adriel : "je veux choisir moi-même le type de
  // carrousel, le type d'à propos...") — le template ne fixe qu'une valeur de DÉPART ;
  // chaque bloc peut être surchargé indépendamment depuis Dashboard > Site vitrine (voir
  // resolveHeroStyle/resolvePortfolioStyle/resolveAboutLayout dans studioSitePage.ts).
  const heroStyle = resolveHeroStyle(sections, template.layoutVariant);
  const portfolioStyle = resolvePortfolioStyle(sections, template.layoutVariant);
  const aboutLayout = resolveAboutLayout(sections, template.layoutVariant);

  // Carrousel configuré dans Réglages > Carrousel — voir HeroCarousel. Le champ est un Json
  // libre en base, on le valide donc avant de le passer au composant.
  const carouselSlides: HeroCarouselSlide[] = Array.isArray(studio.settings?.carouselSlides)
    ? (studio.settings!.carouselSlides as unknown as HeroCarouselSlide[]).filter(
        (s) => s && typeof s === "object" && typeof s.id === "string"
      )
    : [];

  // Le nom du studio est déjà affiché dans l'en-tête (logo + nom) : plus besoin de le
  // répéter en grand titre ici. On garde uniquement un sous-titre optionnel s'il existe,
  // puis directement la barre de filtres par tag + la grille (voir PortfolioGrid).
  const galleryItems: PortfolioGalleryItem[] = featuredGalleries.map((gallery) => {
    // La couverture choisie dans le panel (Design > Couverture) prime sur la première
    // photo par position — c'est elle qui doit apparaître dans la grille "Portfolio".
    const cover =
      gallery.photos.find((p) => p.id === gallery.coverPhotoId) || gallery.photos[0];
    return {
      id: gallery.id,
      slug: gallery.slug,
      title: gallery.title,
      categoryTag: gallery.categoryTag,
      eventDate: gallery.eventDate ? gallery.eventDate.toISOString() : null,
      studioSlug: studio.slug,
      coverUrl: cover
        ? `/api/files/studios/${studio.id}/galleries/${gallery.id}/${cover.id}/thumb.jpg?v=${cover.updatedAt.getTime()}`
        : null,
    };
  });

  // Section "À propos" : UNE structure par template (30/12/2026, retour d'Adriel : les 4
  // templates ne doivent pas se contenter de réordonner/recolorer le même bloc figé) —
  // "classic" (texte gauche / photo droite, comportement historique inchangé), "editorial"
  // (bandeau photo pleine largeur en haut, texte centré en dessous, esprit "intro de
  // magazine"), "bold" (photo en fond plein cadre avec surimpression sombre, texte centré
  // par-dessus — dramatique, assorti au hero/portfolio "bold"), "minimal" (aucune photo,
  // texte seul centré, très aéré — cohérent avec le reste de ce template, délibérément
  // sobre). Les réseaux sociaux (Instagram/Facebook) restent affichés dans les 4 cas.
  function renderAbout() {
    if (!studio) return null;
    if (!studio.settings?.aboutTitle && !studio.settings?.aboutBody && !studio.logoUrl) return null;
    const title = studio.settings?.aboutTitle || `Pourquoi ${studio.name} ?`;
    const body = studio.settings?.aboutBody ? (
      <div
        className="leading-relaxed text-gray-700 [&_a]:underline [&_ol]:ml-5 [&_ol]:list-decimal [&_p]:mb-4 [&_ul]:ml-5 [&_ul]:list-disc"
        dangerouslySetInnerHTML={{ __html: studio.settings.aboutBody }}
      />
    ) : null;
    const socialLinks = (studio.settings?.instagramUrl || studio.settings?.facebookUrl) ? (
      <>
        {studio.settings?.instagramUrl && (
          <a
            href={studio.settings.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-gray-700 transition-colors hover:bg-gray-200"
          >
            <IconInstagram />
          </a>
        )}
        {studio.settings?.facebookUrl && (
          <a
            href={studio.settings.facebookUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Facebook"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-gray-700 transition-colors hover:bg-gray-200"
          >
            <IconFacebook />
          </a>
        )}
      </>
    ) : null;

    if (aboutLayout === "stacked") {
      return (
        <section id="about" className="border-t border-gray-100">
          {studio.logoUrl && (
            <div className="relative aspect-[21/9] w-full overflow-hidden bg-gray-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={studio.logoUrl} alt={studio.name} className="h-full w-full object-cover" />
            </div>
          )}
          <div className="mx-auto max-w-2xl px-6 py-16 text-center">
            <h2 className={style.heading}>{title}</h2>
            {body && <div className="mt-6 space-y-4">{body}</div>}
            {socialLinks && <div className="mt-5 flex justify-center gap-3">{socialLinks}</div>}
          </div>
        </section>
      );
    }

    if (aboutLayout === "overlay") {
      return (
        <section id="about" className="relative overflow-hidden border-t border-gray-100 bg-gray-900">
          {studio.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={studio.logoUrl}
              alt={studio.name}
              className="absolute inset-0 h-full w-full object-cover opacity-50"
            />
          )}
          <div className="relative mx-auto max-w-2xl px-6 py-24 text-center">
            <h2 className="font-sans text-2xl font-black uppercase tracking-tight text-white sm:text-3xl">{title}</h2>
            {body && <div className="mt-6 space-y-4 text-gray-100 [&_a]:text-white">{body}</div>}
            {socialLinks && <div className="mt-5 flex justify-center gap-3 [&_a]:bg-white/10 [&_a]:text-white [&_a]:hover:bg-white/20">{socialLinks}</div>}
          </div>
        </section>
      );
    }

    if (aboutLayout === "textOnly") {
      return (
        <section id="about" className="border-t border-gray-100 bg-white">
          <div className="mx-auto max-w-xl px-6 py-20 text-center">
            <h2 className="font-sans text-sm font-light uppercase tracking-[0.25em] text-gray-900">{title}</h2>
            {body && <div className="mt-6 space-y-4 text-sm font-light text-gray-600">{body}</div>}
            {socialLinks && <div className="mt-6 flex justify-center gap-3">{socialLinks}</div>}
          </div>
        </section>
      );
    }

    // "textLeft" (défaut/historique) et "textRight" (31/12/2026, retour d'Adriel : "est-ce
    // que le texte doit être à droite et l'image à gauche, ou l'image à gauche, le texte à
    // droite") partagent exactement le même bloc, seul l'ordre des 2 colonnes change.
    const reverse = aboutLayout === "textRight";
    return (
      <section id="about" className="border-t border-gray-100">
        <div
          className={`mx-auto flex max-w-6xl flex-col items-center gap-10 px-6 py-20 md:gap-16 ${
            reverse ? "md:flex-row-reverse" : "md:flex-row"
          }`}
        >
          <div className="md:w-1/2">
            <h2 className={style.heading}>{title}</h2>
            {body && <div className="mt-6 space-y-4">{body}</div>}
            {socialLinks && (
              <div className={`mt-4 flex gap-3 ${reverse ? "justify-start" : "justify-end"}`}>{socialLinks}</div>
            )}
          </div>
          {studio.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={studio.logoUrl}
              alt={studio.name}
              className="aspect-[4/5] w-full rounded-lg object-cover md:aspect-auto md:h-[560px] md:w-1/2"
            />
          )}
        </div>
      </section>
    );
  }

  // Un rendu par clé de section connue (voir StudioSectionKey) — null si la section n'a
  // rien à montrer (ex: "à propos" totalement vide). "contactCta" a toujours un rendu grâce
  // à ses valeurs par défaut ci-dessous : contrairement aux autres, un studio qui n'a encore
  // rien configuré voit quand même un appel à l'action complet, comme sur les sites
  // concurrents envoyés en référence par Adriel (29/12/2026).
  const sectionContent: Record<string, React.ReactNode> = {
    hero: (
      <>
        <HeroCarousel slides={carouselSlides} variant={heroStyle} />
        {heroData.subtitle && (
          <section className="mx-auto max-w-4xl px-6 pt-16 text-center">
            <p className="text-lg text-gray-600">{heroData.subtitle}</p>
          </section>
        )}
      </>
    ),
    portfolioPreview: (
      <PortfolioGrid
        galleries={galleryItems}
        ctaHref={`/s/${studio.slug}/portfolio`}
        ctaLabel="Voir le portfolio complet"
        variant={portfolioStyle}
      />
    ),
    about: renderAbout(),
    // Appel à l'action / contact (nouveau, 29/12/2026) — jusqu'ici les coordonnées de
    // contact saisies dans Réglages > Site vitrine (contactEmail/contactPhone) n'étaient
    // affichées nulle part sur la page publique ; cette section leur donne enfin une place,
    // avec un bouton vers la page de contact dédiée (/s/[slug]/contact, déjà existante).
    contactCta: (
      <section className={`border-t border-gray-100 ${style.ctaSection}`}>
        <div className="mx-auto max-w-3xl px-6 py-20 text-center">
          <h2 className={style.ctaTitle}>{ctaData.title || "Envie de réserver une séance ?"}</h2>
          <p className={style.ctaSubtitle}>{ctaData.subtitle || `Contactez ${studio.name} pour en discuter.`}</p>
          <Link href={`/s/${studio.slug}/contact`} className={style.ctaButton} style={ctaButtonStyle}>
            {ctaData.buttonLabel || "Me contacter"}
          </Link>
        </div>
      </section>
    ),
  };

  return (
    <div>
      {sections
        .filter((s) => s.enabled)
        .map((s) => <Fragment key={s.key}>{sectionContent[s.key]}</Fragment>)}
    </div>
  );
}

function IconInstagram() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function IconFacebook() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.99 3.66 9.13 8.44 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99C18.34 21.13 22 16.99 22 12z" />
    </svg>
  );
}
