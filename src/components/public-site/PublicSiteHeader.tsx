"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * En-tête du site public d'un studio : se fixe en haut au défilement (sticky), et met
 * en évidence l'entrée de menu correspondant à la page/section affichée. "Portfolio"
 * mène désormais vers la page dédiée /portfolio (grille complète + pagination) plutôt
 * que l'accueil — seul "À propos" reste une ancre scrollspy sur la page d'accueil
 * (#about) ; les autres (Réserver, Contact, Portfolio) sont de vraies sous-pages, mises
 * en évidence par simple correspondance d'URL. Le lien "Blog" a été retiré de ce menu
 * (demande d'Adriel) ; la page /s/[slug]/blog reste accessible en URL directe.
 *
 * Mobile (30/12/2026, retour d'Adriel : le nom du studio passait sur 2 lignes et
 * chevauchait les 4 liens du menu) : en dessous de sm, le menu inline disparaît au
 * profit d'un bouton "menu" unique qui ouvre les liens empilés sous l'en-tête — même
 * principe que la simplification de la barre d'outils de la galerie (un seul menu
 * plutôt que plusieurs éléments qui se marchent dessus sur petit écran).
 */
export function PublicSiteHeader({
  studioName,
  studioSlug,
  studioLogoUrl,
}: {
  studioName: string;
  studioSlug: string;
  studioLogoUrl: string | null;
}) {
  const pathname = usePathname();
  const isHome = pathname === `/s/${studioSlug}`;
  const [aboutInView, setAboutInView] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!isHome) return;
    const target = document.getElementById("about");
    if (!target) return;
    // Déclenche dès que la section #about atteint le haut de l'écran (sous l'en-tête
    // fixe), plutôt qu'au premier pixel visible en bas — sinon "À propos" s'allumerait
    // trop tôt, bien avant que la section ne soit réellement à l'écran.
    const observer = new IntersectionObserver(
      ([entry]) => setAboutInView(entry.isIntersecting),
      { rootMargin: "-72px 0px -60% 0px", threshold: 0 }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [isHome]);

  // Referme le menu mobile à chaque changement de page — sinon il resterait ouvert
  // par-dessus la page suivante (Portfolio, Réserver, Contact...).
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const links = [
    {
      href: `/s/${studioSlug}/portfolio`,
      label: "Portfolio",
      active: pathname === `/s/${studioSlug}/portfolio`,
    },
    { href: `/s/${studioSlug}#about`, label: "À propos", active: isHome && aboutInView },
    { href: `/s/${studioSlug}/book`, label: "Réserver", active: pathname === `/s/${studioSlug}/book` },
    { href: `/s/${studioSlug}/contact`, label: "Contact", active: pathname === `/s/${studioSlug}/contact` },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-gray-100 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
        <Link
          href={`/s/${studioSlug}`}
          className="flex min-w-0 items-center gap-2 font-serif text-base font-semibold sm:gap-2.5 sm:text-xl"
        >
          {studioLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={studioLogoUrl}
              alt={studioName}
              className="h-8 w-8 shrink-0 rounded-full object-cover sm:h-9 sm:w-9"
            />
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-200 text-sm font-semibold text-gray-600 sm:h-9 sm:w-9">
              {studioName.trim()?.[0]?.toUpperCase() || "?"}
            </span>
          )}
          <span className="truncate">{studioName}</span>
        </Link>

        {/* Bureau : menu complet toujours visible sur une ligne. */}
        <nav className="hidden shrink-0 gap-6 text-sm sm:flex">
          {links.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className={`transition-colors ${
                link.active ? "font-medium text-gray-900" : "text-gray-500 hover:text-gray-900"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Mobile : un seul bouton qui ouvre les 4 liens empilés, pour ne jamais
            chevaucher le nom du studio (voir note ci-dessus). */}
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Menu"
          aria-expanded={menuOpen}
          className="shrink-0 rounded-full p-2 text-gray-700 hover:bg-gray-100 sm:hidden"
        >
          {menuOpen ? <IconClose /> : <IconMenu />}
        </button>
      </div>

      {menuOpen && (
        <nav className="flex flex-col gap-1 border-t border-gray-100 bg-white px-4 py-2 sm:hidden">
          {links.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className={`rounded-md px-2 py-2.5 text-sm ${
                link.active ? "font-medium text-gray-900" : "text-gray-600"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}

function IconMenu() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
    </svg>
  );
}

function IconClose() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <line x1="5" y1="5" x2="19" y2="19" />
      <line x1="19" y1="5" x2="5" y2="19" />
    </svg>
  );
}
