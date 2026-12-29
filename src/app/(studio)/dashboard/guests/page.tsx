"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { PageSpinner } from "@/components/ui/Spinner";

interface GuestDTO {
  id: string;
  email: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  marketingOptIn: boolean;
  createdAt: string;
  galleryId: string;
  galleryTitle: string;
  gallerySlug: string;
}

// Contact collecté par une borne BoothLeh (email, téléphone, nom de l'événement) — demande
// Adriel 29/12/2026, voir GET /api/boothleh/contacts et modèle BoothlehContact dans
// schema.prisma. Onglet "BoothLeh" ci-dessous, à côté de l'onglet "Galerie" historique
// (GuestDTO/GalleryGuest ci-dessus, demandes d'accès via lien invité).
interface BoothlehContactDTO {
  id: string;
  email: string;
  phone: string | null;
  eventName: string;
  createdAt: string;
  galleryId: string;
  galleryTitle: string;
  gallerySlug: string;
}

const STATUS_KEYS: Record<GuestDTO["status"], string> = {
  PENDING: "guests.status.pending",
  APPROVED: "guests.status.approved",
  REJECTED: "guests.status.rejected",
};

const STATUS_STYLES: Record<GuestDTO["status"], string> = {
  PENDING: "bg-amber-50 text-amber-700",
  APPROVED: "bg-emerald-50 text-emerald-700",
  REJECTED: "bg-gray-100 text-gray-500",
};

// Pagination client-side — demande d'Adriel le 12/08/2026 ("mettre la pagination"), puis
// affinée le même jour ("10 par page avec la possibilité de choisir le nombre d'item à
// afficher") : 10 par défaut au lieu de 20, avec un sélecteur pour changer.
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
const DEFAULT_PAGE_SIZE = 10;

/**
 * Liste des invités (GalleryGuest) de toutes les galeries du studio — demande d'Adriel le
 * 05/08/2026 : "voir la liste des emails des invités d'un studio" depuis le panel studio.
 * Recherche par email uniquement ici (côté admin plateforme : filtres studio + date en plus,
 * voir /admin/guests) — un studio n'a qu'à retrouver SES invités, pas besoin de plus.
 *
 * Onglet "BoothLeh" (29/12/2026, demande Adriel) : à côté de la liste "Galerie" ci-dessus
 * (demandes d'accès via lien invité, GalleryGuest), un second onglet liste les contacts
 * (email/téléphone/nom d'événement) collectés par les bornes BoothLeh — voir
 * GET /api/boothleh/contacts et modèle BoothlehContact. Deux jeux de données distincts qui
 * ne se recoupent pas forcément (un invité BoothLeh n'a pas forcément demandé l'accès à la
 * galerie via le lien invité, et inversement), d'où deux onglets plutôt qu'une liste fusionnée.
 */
export default function GuestsPage() {
  const { t, locale } = useLanguage();
  const [tab, setTab] = useState<"gallery" | "boothleh">("gallery");
  const [guests, setGuests] = useState<GuestDTO[] | null>(null);
  const [beContacts, setBeContacts] = useState<BoothlehContactDTO[] | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  useEffect(() => {
    fetch("/api/guests")
      .then((r) => r.json())
      .then((d) => setGuests(d.guests || []));
    fetch("/api/boothleh/contacts")
      .then((r) => r.json())
      .then((d) => setBeContacts(d.contacts || []))
      .catch(() => setBeContacts([]));
  }, []);

  // Revient à la page 1 dès que la recherche, la taille de page ou l'onglet change une
  // liste filtrée plus courte — sinon on peut se retrouver bloqué sur une page vide (page 3
  // sur une recherche qui n'en donne qu'1, ou après être passé de 10 à 100 par page, ou en
  // changeant d'onglet pour une liste plus courte).
  useEffect(() => {
    setPage(1);
  }, [search, pageSize, tab]);

  const filteredGuests = useMemo(() => {
    if (!guests) return [];
    const q = search.trim().toLowerCase();
    if (!q) return guests;
    return guests.filter(
      (g) => g.email.toLowerCase().includes(q) || g.galleryTitle.toLowerCase().includes(q)
    );
  }, [guests, search]);

  const filteredContacts = useMemo(() => {
    if (!beContacts) return [];
    const q = search.trim().toLowerCase();
    if (!q) return beContacts;
    return beContacts.filter(
      (c) =>
        c.email.toLowerCase().includes(q) ||
        (c.phone ?? "").toLowerCase().includes(q) ||
        c.eventName.toLowerCase().includes(q) ||
        c.galleryTitle.toLowerCase().includes(q)
    );
  }, [beContacts, search]);

  const filteredCount = tab === "gallery" ? filteredGuests.length : filteredContacts.length;
  const totalPages = Math.max(1, Math.ceil(filteredCount / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedGuests = filteredGuests.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const pagedContacts = filteredContacts.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  if (!guests || !beContacts) return <PageSpinner />;

  return (
    <div>
      <h1 className="font-serif text-2xl font-semibold">{t("guests.title")}</h1>
      <p className="mt-1 text-sm text-gray-500">
        {tab === "gallery" ? t("guests.subtitle") : t("guests.boothlehSubtitle")}
      </p>

      {/* Onglets Galerie / BoothLeh (29/12/2026) */}
      <div className="mt-4 inline-flex rounded-full border border-gray-200 bg-gray-50 p-1 text-sm">
        <button
          type="button"
          onClick={() => setTab("gallery")}
          className={`rounded-full px-4 py-1.5 font-medium transition ${
            tab === "gallery" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
          }`}
        >
          {t("guests.tabGallery")}
        </button>
        <button
          type="button"
          onClick={() => setTab("boothleh")}
          className={`rounded-full px-4 py-1.5 font-medium transition ${
            tab === "boothleh" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
          }`}
        >
          {t("guests.tabBoothleh")}
        </button>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="w-64">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("guests.searchPlaceholder")}
            className="input w-full"
          />
        </div>
        {/* Nombre d'invités par page réglable — demande d'Adriel le 12/08/2026. */}
        <label className="flex items-center gap-2 text-sm text-gray-600">
          {t("guests.perPage")}
          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className="input w-auto py-1.5 text-sm"
          >
            {PAGE_SIZE_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-gray-200">
        {tab === "gallery" ? (
          <>
            {filteredGuests.length > 0 && (
              <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] gap-3 border-b border-gray-100 bg-gray-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500 sm:grid">
                <span>{t("guests.colEmail")}</span>
                <span>{t("guests.colGallery")}</span>
                <span>{t("guests.colStatus")}</span>
                <span className="text-right">{t("guests.colDate")}</span>
              </div>
            )}
            <div className="divide-y divide-gray-100">
              {filteredGuests.length === 0 && (
                <p className="p-6 text-center text-sm text-gray-500">
                  {guests.length === 0 ? t("guests.empty") : t("guests.emptyNoMatch")}
                </p>
              )}
              {pagedGuests.map((g) => (
                <div
                  key={g.id}
                  className="grid grid-cols-1 gap-1.5 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] sm:items-center sm:gap-3"
                >
                  <p className="truncate text-sm font-medium text-gray-900">{g.email}</p>
                  <Link
                    href={`/dashboard/galleries/${g.galleryId}`}
                    className="truncate text-sm text-brand-600 hover:underline"
                  >
                    {g.galleryTitle}
                  </Link>
                  <span className={`inline-block w-fit rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[g.status]}`}>
                    {t(STATUS_KEYS[g.status])}
                  </span>
                  <p className="text-left text-xs text-gray-400 sm:text-right">
                    {new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(g.createdAt))}
                  </p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            {filteredContacts.length > 0 && (
              <div className="hidden grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] gap-3 border-b border-gray-100 bg-gray-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500 sm:grid">
                <span>{t("guests.colEmail")}</span>
                <span>{t("guests.colPhone")}</span>
                <span>{t("guests.colEvent")}</span>
                <span className="text-right">{t("guests.colDate")}</span>
              </div>
            )}
            <div className="divide-y divide-gray-100">
              {filteredContacts.length === 0 && (
                <p className="p-6 text-center text-sm text-gray-500">
                  {beContacts.length === 0 ? t("guests.boothlehEmpty") : t("guests.boothlehEmptyNoMatch")}
                </p>
              )}
              {pagedContacts.map((c) => (
                <div
                  key={c.id}
                  className="grid grid-cols-1 gap-1.5 p-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] sm:items-center sm:gap-3"
                >
                  <p className="truncate text-sm font-medium text-gray-900">{c.email}</p>
                  <p className="truncate text-sm text-gray-700">{c.phone || "—"}</p>
                  <Link
                    href={`/dashboard/galleries/${c.galleryId}`}
                    className="truncate text-sm text-brand-600 hover:underline"
                    title={c.galleryTitle}
                  >
                    {c.eventName}
                  </Link>
                  <p className="text-left text-xs text-gray-400 sm:text-right">
                    {new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(c.createdAt))}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {filteredCount > pageSize && (
        <div className="mt-6 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="btn-secondary px-3 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("guests.prevPage")}
          </button>
          <span className="text-sm text-gray-500">
            {t("guests.pageInfo").replace("{page}", String(currentPage)).replace("{total}", String(totalPages))}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            className="btn-secondary px-3 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("guests.nextPage")}
          </button>
        </div>
      )}
    </div>
  );
}
