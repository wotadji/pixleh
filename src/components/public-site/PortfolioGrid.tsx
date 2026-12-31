import Link from "next/link";
import { PortfolioCard, formatEventDate, type PortfolioGalleryItem } from "./PortfolioCard";
import type { StudioLayoutVariant } from "@/lib/studioSitePage";

export type { PortfolioGalleryItem };

/**
 * Aperçu "Portfolio" sur la page d'accueil du studio : un nombre limité de galeries
 * (voir `take` dans page.tsx), suivi d'un bouton vers la page /portfolio complète — qui,
 * elle, propose le filtre par tag et la pagination (voir portfolio/page.tsx). Pas de
 * filtre ici : avec seulement quelques galeries affichées, une barre de filtres n'aurait
 * pas grand intérêt et ferait doublon avec la page complète.
 *
 * `variant` (30/12/2026, retour d'Adriel : la grille ne doit pas être identique pour tous
 * les photographes) — une vraie mise en page différente par template : "classic" (grille
 * régulière, inchangée), "editorial" (une galerie en grand format magazine puis le reste
 * en grille), "bold" (galerie vedette plein format + légendes superposées en gros, contraste
 * fort), "minimal" (une seule rangée de 3, très aéré, légendes discrètes).
 */
export function PortfolioGrid({
  galleries,
  ctaHref,
  ctaLabel,
  variant = "classic",
}: {
  galleries: PortfolioGalleryItem[];
  /** Lien vers la page /portfolio complète, affiché sous la grille. */
  ctaHref?: string;
  ctaLabel?: string;
  variant?: StudioLayoutVariant;
}) {
  if (variant === "gallery") return <GalleryGrid galleries={galleries} />;
  if (variant === "editorial") return <EditorialGrid galleries={galleries} ctaHref={ctaHref} ctaLabel={ctaLabel} />;
  if (variant === "bold") return <BoldGrid galleries={galleries} ctaHref={ctaHref} ctaLabel={ctaLabel} />;
  if (variant === "minimal") return <MinimalGrid galleries={galleries} ctaHref={ctaHref} ctaLabel={ctaLabel} />;

  // "classic" (défaut/historique) — inchangé.
  return (
    <div>
      <section className="mx-auto grid max-w-6xl grid-cols-2 gap-x-2 gap-y-10 px-6 pb-14 pt-10 sm:grid-cols-3">
        {galleries.map((gallery) => (
          <PortfolioCard key={gallery.id} gallery={gallery} />
        ))}
        {galleries.length === 0 && <EmptyMessage />}
      </section>
      <CtaLink href={ctaHref} label={ctaLabel} show={galleries.length > 0} />
    </div>
  );
}

function EmptyMessage({ light }: { light?: boolean }) {
  return (
    <p className={`col-span-full text-center text-sm ${light ? "text-gray-400" : "text-gray-500"}`}>
      Aucune galerie publiée pour le moment.
    </p>
  );
}

function CtaLink({
  href,
  label,
  show,
  className,
}: {
  href?: string;
  label?: string;
  show: boolean;
  className?: string;
}) {
  if (!href || !show) return null;
  return (
    <div className="flex justify-center pb-20">
      <Link
        href={href}
        className={
          className ||
          "rounded-full border border-gray-300 px-6 py-2.5 text-sm font-medium uppercase tracking-widest text-gray-700 transition-colors hover:border-gray-900 hover:text-gray-900"
        }
      >
        {label || "Voir le portfolio complet"}
      </Link>
    </div>
  );
}

function EditorialGrid({
  galleries,
  ctaHref,
  ctaLabel,
}: {
  galleries: PortfolioGalleryItem[];
  ctaHref?: string;
  ctaLabel?: string;
}) {
  if (galleries.length === 0) {
    return (
      <section className="px-6 pb-14 pt-10">
        <EmptyMessage />
      </section>
    );
  }
  const [first, ...rest] = galleries;
  return (
    <div>
      <section className="mx-auto max-w-6xl px-6 pb-4 pt-10">
        <Link href={`/${first.studioSlug}/portfolio/${first.slug}`} className="group block">
          <div className="relative aspect-[21/9] overflow-hidden rounded-lg bg-gray-100">
            {first.coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={first.coverUrl}
                alt={first.title}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            )}
          </div>
          <div className="mt-4 text-center">
            <p className="font-serif text-lg text-gray-900">{first.title}</p>
            {first.eventDate && (
              <p className="mt-1 text-xs uppercase tracking-wide text-gray-400">{formatEventDate(first.eventDate)}</p>
            )}
          </div>
        </Link>
      </section>
      {rest.length > 0 && (
        <section className="mx-auto grid max-w-6xl grid-cols-2 gap-x-4 gap-y-10 px-6 pb-14 pt-6 sm:grid-cols-3">
          {rest.map((gallery) => (
            <PortfolioCard key={gallery.id} gallery={gallery} />
          ))}
        </section>
      )}
      <CtaLink href={ctaHref} label={ctaLabel} show className="border-gray-900 text-gray-900 rounded-none border-b border-x-0 border-t-0 px-0 pb-1 uppercase tracking-[0.2em] hover:border-gray-400 hover:text-gray-400" />
    </div>
  );
}

function BoldGrid({
  galleries,
  ctaHref,
  ctaLabel,
}: {
  galleries: PortfolioGalleryItem[];
  ctaHref?: string;
  ctaLabel?: string;
}) {
  if (galleries.length === 0) {
    return (
      <section className="px-6 pb-14 pt-10">
        <EmptyMessage />
      </section>
    );
  }
  const [first, ...rest] = galleries;
  return (
    <div>
      <Link href={`/${first.studioSlug}/portfolio/${first.slug}`} className="group relative block aspect-[16/8] w-full overflow-hidden bg-gray-900 sm:aspect-[16/6]">
        {first.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={first.coverUrl}
            alt={first.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
        <div className="absolute bottom-6 left-6 right-6 sm:bottom-10 sm:left-10">
          <p className="font-sans text-2xl font-black uppercase leading-none tracking-tight text-white sm:text-4xl">
            {first.title}
          </p>
        </div>
      </Link>
      {rest.length > 0 && (
        <section className="mx-auto grid max-w-6xl grid-cols-1 gap-3 px-6 py-6 sm:grid-cols-2">
          {rest.map((gallery) => (
            <Link
              key={gallery.id}
              href={`/${gallery.studioSlug}/portfolio/${gallery.slug}`}
              className="group relative block aspect-[4/3] overflow-hidden rounded-sm bg-gray-100"
            >
              {gallery.coverUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={gallery.coverUrl}
                  alt={gallery.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4">
                <p className="font-sans text-sm font-black uppercase tracking-tight text-white">{gallery.title}</p>
              </div>
            </Link>
          ))}
        </section>
      )}
      <CtaLink href={ctaHref} label={ctaLabel} show className="rounded-sm bg-gray-900 px-10 py-4 text-sm font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-80" />
    </div>
  );
}

function MinimalGrid({
  galleries,
  ctaHref,
  ctaLabel,
}: {
  galleries: PortfolioGalleryItem[];
  ctaHref?: string;
  ctaLabel?: string;
}) {
  if (galleries.length === 0) {
    return (
      <section className="px-6 pb-14 pt-10">
        <EmptyMessage light />
      </section>
    );
  }
  const shown = galleries.slice(0, 3);
  return (
    <div>
      <section className="mx-auto grid max-w-5xl grid-cols-1 gap-10 px-6 pb-16 pt-14 sm:grid-cols-3">
        {shown.map((gallery) => (
          <Link key={gallery.id} href={`/${gallery.studioSlug}/portfolio/${gallery.slug}`} className="group block">
            <div className="relative aspect-[3/4] overflow-hidden bg-gray-50">
              {gallery.coverUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={gallery.coverUrl}
                  alt={gallery.title}
                  className="h-full w-full object-cover transition-opacity duration-300 group-hover:opacity-80"
                />
              )}
            </div>
            <p className="mt-4 text-center text-xs font-light uppercase tracking-[0.25em] text-gray-600">
              {gallery.title}
            </p>
          </Link>
        ))}
      </section>
      <CtaLink
        href={ctaHref}
        label={ctaLabel}
        show
        className="border-b border-gray-900 pb-1 text-xs font-light uppercase tracking-[0.25em] text-gray-900 transition-colors hover:border-gray-400 hover:text-gray-400"
      />
    </div>
  );
}


function GalleryGrid({ galleries }: { galleries: PortfolioGalleryItem[] }) {
  // Famille "gallery" (Malibu/Berlin/Lisbon/Oslo/Tuscany...) : la galerie EST la page
  // d'accueil, pas un aperçu avec un bouton "voir plus" — suite ininterrompue de photos,
  // sans fioriture (pas d'arrondi, pas d'ombre, légendes discrètes sous chaque photo).
  if (galleries.length === 0) {
    return (
      <section className="px-6 py-14">
        <EmptyMessage light />
      </section>
    );
  }
  return (
    <section className="mx-auto grid max-w-6xl grid-cols-2 gap-1 px-1 py-1 sm:grid-cols-3 sm:gap-2 sm:px-6 sm:py-10">
      {galleries.map((gallery) => (
        <Link key={gallery.id} href={`/${gallery.studioSlug}/portfolio/${gallery.slug}`} className="group block">
          <div className="relative aspect-[4/5] overflow-hidden bg-gray-100">
            {gallery.coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={gallery.coverUrl}
                alt={gallery.title}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            )}
          </div>
          <p className="mt-2 text-center text-xs uppercase tracking-wide text-gray-500">{gallery.title}</p>
        </Link>
      ))}
    </section>
  );
}
