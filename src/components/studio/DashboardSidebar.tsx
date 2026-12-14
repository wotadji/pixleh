"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { SignOutButton } from "@/components/studio/SignOutButton";
import { PixlehLogo } from "@/components/marketing/PixlehLogo";
import { InfoBubble } from "@/components/shared/InfoBubble";

export function DashboardSidebar({
  studioName,
  studioSlug,
  isPlatformAdmin,
  unreadClientsCount = 0,
  profileIncomplete = false,
  missingLogo = false,
  missingContactEmail = false,
  open = false,
  onClose,
  manualCollapsed = null,
  onToggleCollapsed,
  boothlehAccess = false,
}: {
  /** Nom du studio (Studio.name), affiché sous "pixleh" — remplace le nom de l'utilisateur
   * connecté (30/07/2026, demande d'Adriel) : le studio peut avoir plusieurs membres (OWNER/
   * TEAM), donc le nom du studio identifie mieux "où on est" que celui de la personne connectée. */
  studioName: string;
  studioSlug: string;
  isPlatformAdmin?: boolean;
  /** Nombre de clients/prospects avec un message de contact non lu — bulle rouge sur le
   * lien "Clients" (même style que le badge Remarques dans GalleryManager). */
  unreadClientsCount?: number;
  /** Profil studio incomplet (logo et/ou email de contact manquants) — affiche une pastille
   * discrète sur l'avatar, avec une bulle expliquant quoi compléter (03/08/2026, demande
   * d'Adriel). Calculé côté layout à partir de Studio.logoUrl / StudioSettings.contactEmail. */
  profileIncomplete?: boolean;
  missingLogo?: boolean;
  missingContactEmail?: boolean;
  /** État ouvert/fermé du tiroir mobile, porté par DashboardShell (useState côté client) —
   * sans effet à partir de md, où la sidebar reste statique comme avant (04/08/2026, chantier
   * responsivité dashboard). */
  open?: boolean;
  onClose?: () => void;
  /** Préférence manuelle explicite (bouton d'affichage/masquage, demande d'Adriel le
   * 18/09/2026) — `null` = pas de préférence, on suit `autoCollapsed` (repli automatique,
   * désormais actif sur toutes les pages du dashboard, voir plus bas) ; `true`/`false` prime
   * sur l'automatique le temps de rester sur la page courante. Portée par DashboardShell
   * (useState, remis à `null` à chaque changement de page — pas de persistance entre pages,
   * corrigé le 18/09/2026 après retour d'Adriel : un choix manuel figé en localStorage
   * masquait complètement le repli automatique sur toutes les autres pages). */
  manualCollapsed?: boolean | null;
  onToggleCollapsed?: (next: boolean) => void;
  /** Plan du studio (Plan.boothlehEnabled) ET feature plateforme ("boothleh") toutes les
   * deux vraies (voir dashboard/layout.tsx) -- affiche le lien "BoothLeh" juste au-dessus de
   * "Paramètres" (cahier des charges BoothLeh 14.1 : "positionné dans la section 'Site &
   * réglages' de la sidebar réelle, juste au-dessus de Paramètres"). Masqué entièrement
   * (pas grisé) sinon -- l'upsell se fait depuis Facturation, pas ici. */
  boothlehAccess?: boolean;
}) {
  const { t } = useLanguage();
  const pathname = usePathname();

  // "/dashboard" (Vue d'ensemble) ne doit s'allumer que sur la page exacte, sinon il
  // resterait actif sur toutes les sous-pages (/dashboard/galleries, etc.) puisqu'elles
  // commencent toutes par le même préfixe.
  function isActive(href: string) {
    if (href === "/dashboard") return pathname === "/dashboard";
    return pathname === href || pathname?.startsWith(`${href}/`);
  }

  // Sidebar rétractable en icônes seules (12/09/2026, chantier UX/UI demandé par Adriel,
  // inspiré de Picstudio : "quand on clique sur galerie le sidebar recule et cela crée plus
  // d'espace"), initialement limité à la page détail d'une galerie. Étendu le 18/09/2026
  // (demande d'Adriel : "le meme comportement de sidebar sur tout les boutons de sidebar") à
  // TOUTES les sections du dashboard : cliquer n'importe quel lien de la sidebar (Clients,
  // Réservations, Contrats, Réglages...) replie maintenant la sidebar exactement comme le
  // faisait déjà l'ouverture d'une galerie. Seules deux pages restent en sidebar dépliée :
  // "/dashboard" (Vue d'ensemble, page d'atterrissage) et le formulaire de création de galerie
  // (/dashboard/galleries/new), qui a besoin de toute la largeur. `collapsed` ne doit produire
  // son effet qu'à partir de md (voir classes `md:` ci-dessous) : sous md la sidebar est un
  // tiroir plein écran temporaire, la place n'y est pas un problème, donc on y garde toujours
  // les libellés complets.
  const autoCollapsed =
    !!pathname && pathname !== "/dashboard" && !/^\/dashboard\/galleries\/new(\/|$)/.test(pathname);
  // Bouton manuel d'affichage/masquage (demande d'Adriel le 18/09/2026) : quand l'utilisateur
  // a explicitement choisi (manualCollapsed non nul), ce choix prime sur le repli automatique
  // ci-dessus, sur TOUTES les pages du dashboard (pas seulement dans une galerie).
  const collapsed = manualCollapsed ?? autoCollapsed;

  // `onboarding` : identifiant ciblé par OnboardingGuide (voir data-onboarding-target
  // ci-dessous) pour dessiner une flèche vers CE lien précis pendant l'étape correspondante
  // du guide de bienvenue — undefined pour les liens non couverts par le guide.
  //
  // Redesign du 01/08/2026 (demande d'Adriel : "design pro et expert de ce sidebar") : la
  // liste plate de 10 liens devient 3 groupes visuels (Principal / Activité / Site & réglages)
  // avec une icône par lien — même logique de regroupement que le dashboard Prodigi vu par
  // Adriel (CATALOGUE / SETTINGS), qui rend un menu long bien plus rapide à scanner qu'une
  // liste continue de libellés texte.
  const groups: { label: string; items: { href: string; label: string; icon: JSX.Element; onboarding?: string }[] }[] = [
    {
      label: t("nav.groupMain"),
      items: [
        { href: "/dashboard", label: t("nav.overview"), icon: <IconGrid />, onboarding: "overview" },
        { href: "/dashboard/galleries", label: t("nav.galleries"), icon: <IconImage />, onboarding: "galleries" },
        { href: "/dashboard/clients", label: t("nav.clients"), icon: <IconUsers />, onboarding: "clients" },
        // "Invités" ajouté le 05/08/2026 (demande d'Adriel) — liste des emails GalleryGuest de
        // toutes les galeries du studio (voir /dashboard/guests), distinct de "Clients" (Client
        // du CRM) : un invité n'est jamais un Client, juste un email ayant demandé l'accès à
        // une galerie via le lien invité.
        { href: "/dashboard/guests", label: t("nav.guests"), icon: <IconGuest /> },
      ],
    },
    {
      label: t("nav.groupActivity"),
      items: [
        // "Boutique" masquée temporairement du menu studio (31/07/2026, demande d'Adriel :
        // "pour un début masquer le bouton boutique et blog dans le panel du studio, nous le
        // ferons après") — dans le cadre du chantier "impression pixleh/Prodigi" : la gestion
        // des produits d'impression bascule vers le panel Admin plateforme. Page/route non
        // supprimée, juste retirée de la nav — à réactiver ou retravailler plus tard.
        { href: "/dashboard/orders", label: t("nav.orders"), icon: <IconBag /> },
        // "Transfert rapide" ajouté le 18/09/2026 (demande d'Adriel : "dans le sidebar
        // ajouter la fonctionnalité transfert rapide permettant de transferer des traveaux
        // sans toute fois creer une galerie") — voir modèle QuickTransfer.
        { href: "/dashboard/quick-transfers", label: t("nav.quickTransfers"), icon: <IconSend /> },
        { href: "/dashboard/bookings", label: t("nav.bookings"), icon: <IconCalendar /> },
        { href: "/dashboard/contracts", label: t("nav.contracts"), icon: <IconContract /> },
        { href: "/dashboard/invoices", label: t("nav.invoices"), icon: <IconInvoice /> },
        { href: "/dashboard/billing", label: t("nav.billing"), icon: <IconCard /> },
      ],
    },
    {
      label: t("nav.groupSite"),
      items: [
        { href: "/dashboard/website", label: t("nav.website"), icon: <IconGlobe />, onboarding: "website" },
        // Lien "BoothLeh" (borne de retrouvailles photo, voir cahier des charges BoothLeh
        // section 14.1) -- juste au-dessus de "Paramètres" comme prévu par la maquette,
        // visible seulement si le plan du studio inclut BoothLeh (voir boothlehAccess
        // ci-dessus) : masqué plutôt que grisé pour les studios qui n'y ont pas accès, l'upsell
        // se fait depuis Facturation (voir /dashboard/boothleh, qui affiche son propre écran
        // d'upsell en repli pour un accès direct par URL).
        ...(boothlehAccess
          ? [{ href: "/dashboard/boothleh", label: t("nav.boothleh"), icon: <IconBoothleh /> }]
          : []),
        { href: "/dashboard/settings", label: t("nav.settings"), icon: <IconSettings /> },
      ],
    },
  ];

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 -translate-x-full flex-col overflow-y-auto border-r border-gray-100 bg-gray-50 p-4 transition-all duration-200 ease-in-out md:sticky md:top-0 md:translate-x-0 ${
        collapsed ? "md:w-[76px] md:overflow-x-hidden md:p-3" : "md:w-64"
      } ${open ? "translate-x-0" : ""}`}
    >
      <div
        className={`mb-5 flex items-center px-1 ${
          collapsed ? "md:flex-col md:gap-2 md:justify-center" : "justify-between"
        }`}
      >
        {/* Logo resté trop petit dans tout le panel photographe malgré les précédents
            ajustements (retour d'Adriel le 15/09/2026) — le mark utilise maintenant
            directement /icon.svg (le favicon, cf. PixlehLogo) au lieu d'un SVG inline
            dupliqué, avec une taille de base montée à 40px, bien visible même dans le
            rail d'icônes de 76px (galerie ouverte, sidebar repliée). Le mot "pixleh"
            n'y a pas la place de s'afficher entier et se coupait en "pix" : on le masque
            en CSS (md:hidden, comme le reste des libellés de cette sidebar) pour ne
            garder que le mark à partir du breakpoint desktop. */}
        <PixlehLogo size={40} wordmarkClassName={collapsed ? "md:hidden" : ""} />
        <button
          type="button"
          onClick={onClose}
          aria-label={t("nav.closeMenu")}
          title={t("nav.closeMenu")}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 md:hidden"
        >
          <IconClose />
        </button>
        {/* Bouton manuel d'affichage/masquage de la sidebar (demande d'Adriel le 18/09/2026)
            — desktop uniquement (md:flex, caché en base) : sous md la sidebar est un tiroir
            plein écran temporaire fermé par IconClose ci-dessus, pas besoin d'un second
            bouton. En mode replié, le conteneur passe en colonne (voir classes plus haut)
            pour que ce bouton se place sous le logo plutôt que de déborder du rail 76px. */}
        <button
          type="button"
          onClick={() => onToggleCollapsed?.(!collapsed)}
          aria-label={collapsed ? t("nav.expandSidebar") : t("nav.collapseSidebar")}
          title={collapsed ? t("nav.expandSidebar") : t("nav.collapseSidebar")}
          className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gray-300 text-gray-400 hover:border-gray-400 hover:bg-gray-100 hover:text-gray-600 md:flex"
        >
          <IconSidebarToggle collapsed={collapsed} />
        </button>
      </div>

      {/* Identité studio — remplace le simple texte par une carte façon "compte actif",
          plus reconnaissable en un coup d'œil quand on jongle entre plusieurs studios.
          Repliée sur l'avatar seul (nom masqué) en mode icônes (voir `collapsed`). */}
      <div
        className={`mb-5 flex items-center gap-2.5 rounded-xl border border-gray-200 bg-white px-3 py-2.5 ${
          collapsed ? "md:justify-center md:px-2" : ""
        }`}
      >
        <div className="relative shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">
            {studioName.trim().slice(0, 1).toUpperCase() || "?"}
          </div>
          {profileIncomplete && (
            // Le déclencheur doit être positionné directement par CE wrapper (collé sur
            // l'avatar, coin haut-droit) — pas par une classe "absolute" sur le contenu du
            // trigger lui-même, qui serait alors positionnée par rapport au wrapper interne
            // de InfoBubble (relative inline-flex, en flux normal) et finirait décollée de
            // l'avatar (bug repéré le 03/08/2026 sur capture d'Adriel : la pastille flottait
            // en bas de la carte au lieu d'être collée à l'avatar).
            <div className="absolute -right-0.5 -top-0.5">
              <InfoBubble
                trigger={
                  <span className="block h-2.5 w-2.5 rounded-full border-2 border-white bg-amber-500" />
                }
                triggerLabel={t("studio.sidebar.incompleteProfile.trigger")}
              >
                <p className="text-xs font-semibold text-gray-900">{t("studio.sidebar.incompleteProfile.title")}</p>
                <ul className="mt-1.5 space-y-1 text-xs text-gray-600">
                  {missingLogo && (
                    <li className="flex items-center gap-1.5">
                      <span className="h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                      {t("studio.sidebar.incompleteProfile.missingLogo")}
                    </li>
                  )}
                  {missingContactEmail && (
                    <li className="flex items-center gap-1.5">
                      <span className="h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                      {t("studio.sidebar.incompleteProfile.missingContactEmail")}
                    </li>
                  )}
                </ul>
                <Link
                  href="/dashboard/settings"
                  className="mt-2 block text-xs font-medium text-brand-600 hover:text-brand-700"
                >
                  {t("studio.sidebar.incompleteProfile.cta")}
                </Link>
              </InfoBubble>
            </div>
          )}
        </div>
        <p className={`truncate text-sm font-medium text-gray-900 ${collapsed ? "md:hidden" : ""}`}>{studioName}</p>
      </div>

      <nav className="flex-1 space-y-5">
        {groups.map((group) => (
          <div key={group.label}>
            <p
              className={`mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-gray-400 ${
                collapsed ? "md:hidden" : ""
              }`}
            >
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  data-onboarding-target={item.onboarding}
                  title={collapsed ? item.label : undefined}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors ${
                    isActive(item.href)
                      ? "border-brand-600 bg-white font-medium text-gray-900 shadow-sm"
                      : "border-transparent text-gray-600 hover:bg-gray-100"
                  } ${collapsed ? "md:relative md:justify-center md:px-2" : ""}`}
                >
                  <span className={isActive(item.href) ? "text-brand-600" : "text-gray-400"}>{item.icon}</span>
                  <span className={`flex-1 truncate ${collapsed ? "md:hidden" : ""}`}>{item.label}</span>
                  {item.href === "/dashboard/clients" && unreadClientsCount > 0 && (
                    <span
                      className={`flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-semibold text-white ${
                        collapsed ? "md:absolute md:right-1.5 md:top-1.5 md:h-2.5 md:min-w-0 md:w-2.5 md:p-0" : ""
                      }`}
                    >
                      <span className={collapsed ? "md:hidden" : ""}>{unreadClientsCount}</span>
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {isPlatformAdmin && (
        <div className="mt-5 border-t border-gray-200 pt-4">
          <Link
            href="/admin"
            title={collapsed ? "Administration pixleh" : undefined}
            className={`flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 ${
              collapsed ? "md:px-2" : ""
            }`}
          >
            <IconShield />
            <span className={collapsed ? "md:hidden" : ""}>Administration pixleh</span>
          </Link>
        </div>
      )}

      <div className="mt-4 space-y-0.5 border-t border-gray-200 pt-4">
        <Link
          href={`/s/${studioSlug}`}
          target="_blank"
          title={collapsed ? t("nav.viewPublicSite") : undefined}
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-brand-600 hover:bg-brand-50 ${
            collapsed ? "md:justify-center md:px-2" : ""
          }`}
        >
          <IconExternalLink />
          <span className={`truncate ${collapsed ? "md:hidden" : ""}`}>{t("nav.viewPublicSite")}</span>
        </Link>
        <SignOutButton
          label={<span className={collapsed ? "md:hidden" : ""}>{t("nav.signOut")}</span>}
          icon={<IconLogout />}
          title={collapsed ? t("nav.signOut") : undefined}
          className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-gray-600 hover:bg-gray-100 ${
            collapsed ? "md:justify-center md:px-2" : ""
          }`}
        />
      </div>
      {/* Sélecteur de langue masqué en mode icônes (md) : son bouton pleine largeur avec
          texte + dropdown ne peut pas se réduire proprement à une icône — reste accessible
          sur mobile (tiroir) et sur toutes les autres pages du dashboard. */}
      <div className={`mt-3 border-t border-gray-200 pt-3 ${collapsed ? "md:hidden" : ""}`}>
        <LanguageSwitcher />
      </div>
    </aside>
  );
}

/** Chevron du bouton manuel d'affichage/masquage — pointe vers la droite (déplier) quand
 * `collapsed` est vrai, vers la gauche (replier) sinon, comme les boutons équivalents du
 * panneau Sections dans GalleryManager (même style visuel : pastille ronde bordée). */
function IconSidebarToggle({ collapsed }: { collapsed: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      {collapsed ? (
        <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

function IconClose() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M5.5 5.5l13 13M18.5 5.5l-13 13" strokeLinecap="round" />
    </svg>
  );
}

function IconGrid() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.5" />
      <rect x="13" y="3.5" width="7.5" height="7.5" rx="1.5" />
      <rect x="3.5" y="13" width="7.5" height="7.5" rx="1.5" />
      <rect x="13" y="13" width="7.5" height="7.5" rx="1.5" />
    </svg>
  );
}

function IconImage() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="2" />
      <path d="M21 16.5L15.5 11 5 20" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconUsers() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 20c0-3.3 2.5-6 5.5-6s5.5 2.7 5.5 6" strokeLinecap="round" />
      <path d="M16 5.2c1.7.5 3 2.1 3 3.9 0 1.9-1.3 3.4-3 3.9" strokeLinecap="round" />
      <path d="M15 14c2.5.3 4.5 2.6 4.5 6" strokeLinecap="round" />
    </svg>
  );
}

function IconGuest() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 20c0-4.1 3.4-7.5 7.5-7.5s7.5 3.4 7.5 7.5" strokeLinecap="round" />
      <path d="M9 9.5l1.5 1.5L15 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Avion en papier — icône du lien "Transfert rapide" (18/09/2026), distincte de IconShareLink
 * (utilisée dans GalleryManager pour le partage d'une galerie) pour bien marquer qu'il s'agit
 * d'un envoi ponctuel de fichiers plutôt que d'un lien de galerie permanent. */
function IconSend() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M22 2L11 13" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 2l-7 20-4-9-9-4 20-7z" strokeLinejoin="round" />
    </svg>
  );
}

function IconBag() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M6 8h12l1 12.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20.5L6 8Z" strokeLinejoin="round" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" strokeLinecap="round" />
    </svg>
  );
}

function IconCalendar() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="3.5" y="5" width="17" height="16" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" strokeLinecap="round" />
    </svg>
  );
}

function IconContract() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M7 3h8l4 4v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" strokeLinejoin="round" />
      <path d="M15 3v4h4" strokeLinejoin="round" />
      <path d="M8.5 13.5l2 2 5-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconInvoice() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path
        d="M7 3h10a1 1 0 0 1 1 1v16l-2.5-1.5L13 20l-2.5-1.5L8 20l-2.5-1.5L3 20V6a1 1 0 0 1 1-1h1"
        strokeLinejoin="round"
      />
      <path d="M8 9h8M8 13h8M8 17h4" strokeLinecap="round" />
    </svg>
  );
}

function IconCard() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
      <path d="M2.5 10h19" strokeLinecap="round" />
      <path d="M6 14.5h4" strokeLinecap="round" />
    </svg>
  );
}

function IconGlobe() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z" strokeLinecap="round" />
    </svg>
  );
}

function IconSettings() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="3" />
      <path
        d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.5-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1L15 3.5h-6l-.3 2.6a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4L4.6 11a7.6 7.6 0 0 0 0 2l-2 1.5 2 3.4 2.4-1a7.6 7.6 0 0 0 1.7 1l.3 2.6h6l.3-2.6a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.4-2-1.5Z"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Icône du lien "BoothLeh" -- cadre de scan facial, distinct des pictos Pixleh
 * environnants pour bien marquer que c'est un module propre (voir l'accent or dédié à
 * BoothLeh dans la maquette, cahier des charges 14.3). */
function IconBoothleh() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M4 8V6a2 2 0 0 1 2-2h2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 8V6a2 2 0 0 0-2-2h-2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 16v2a2 2 0 0 0 2 2h2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 16v2a2 2 0 0 1-2 2h-2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function IconShield() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3Z" strokeLinejoin="round" />
      <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconExternalLink() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M9 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14 4h6v6M20 4l-9 9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconLogout() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16 17l5-5-5-5M21 12H9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
