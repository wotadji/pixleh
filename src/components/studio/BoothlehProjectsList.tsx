"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { galleryInitials, galleryColorForTitle } from "@/lib/galleryVisual";

export interface BoothlehProjectItem {
  collectionId: string;
  projectName: string;
  galleryId: string;
  galleryTitle: string;
  gallerySlug: string;
  hasEvent: boolean;
  createdAt: string;
  photoCount: number;
  /** Suffixe de query string (`&expires=...&sig=...`) signé côté serveur (voir
   * src/lib/boothlehAuth.ts, signLaunchParams) à ajouter à toute URL /boothleh/launch* —
   * jamais calculé ici (BOOTHLEH_SHARED_SECRET est un secret serveur, ce composant est
   * "use client"). Chaîne vide tant que BOOTHLEH_SHARED_SECRET n'est pas configuré. */
  launchParams: string;
}

// --- Barre d'outils (recherche / tri / filtre statut / disposition d'affichage), cahier des
// charges BoothLeh 14.28 : retour d'Adriel avec une capture de la page "Galeries" Pixleh —
// une fois qu'il y a beaucoup de projets, il faut pouvoir trier, filtrer par statut et
// choisir la disposition (liste / grille large / grille compacte), comme pour les galeries.
// Mêmes composants et la même disposition que GalleriesListView.tsx, simplifiés (pas de
// filtres par date ni de favoris, qui n'ont pas d'équivalent pour un projet BoothLeh).
type SortOrder = "newest" | "oldest" | "mostPhotos";
type ViewMode = "grid" | "compact" | "list";
type StatusFilter = "any" | "linked" | "pending";

const VIEW_STORAGE_KEY = "pixistudio.boothleh.view";

function SearchIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none">
      <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.5" />
      <path d="M17 17l-3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 20 20"
      fill="none"
      className={`transition-transform ${open ? "rotate-180" : ""}`}
    >
      <path d="M5 8l5 5 5-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function pillClass(active: boolean): string {
  return `inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm ${
    active ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
  }`;
}

function ListOption({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`block w-full px-4 py-2 text-left text-sm ${
        selected ? "bg-gray-50 font-medium text-gray-900" : "text-gray-700 hover:bg-gray-50"
      }`}
    >
      {label}
    </button>
  );
}

/** Puce de filtre générique : déclencheur en pilule + panneau positionné dessous, visible
 * uniquement quand `openId === id` (même composant que GalleriesListView.tsx). */
function FilterChip({
  id,
  label,
  active,
  openId,
  onToggle,
  children,
}: {
  id: string;
  label: string;
  active: boolean;
  openId: string | null;
  onToggle: (id: string) => void;
  children: React.ReactNode;
}) {
  const isOpen = openId === id;
  return (
    <div className="relative">
      <button type="button" onClick={() => onToggle(id)} className={pillClass(active)}>
        {label}
        <ChevronIcon open={isOpen} />
      </button>
      {isOpen && (
        <div className="absolute left-0 top-full z-30 mt-2 w-56 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg">
          {children}
        </div>
      )}
    </div>
  );
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { year: "numeric", month: "short", day: "numeric" });
}

function statusDotColor(hasEvent: boolean): string {
  return hasEvent ? "bg-emerald-500" : "bg-amber-500";
}

function statusLabel(hasEvent: boolean): string {
  return hasEvent ? "Événement lié" : "En attente d'un événement";
}

/** Menu "⋯" autonome (ouverture/fermeture propre, se ferme au clic en dehors) utilisé pour
 * replier les actions secondaires d'une carte en grille compacte. */
function OverflowMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Plus d'actions"
        className="rounded-lg border border-gray-300 px-2 py-1 text-[11px] font-medium text-gray-700 hover:bg-gray-50"
      >
        ⋯
      </button>
      {open && (
        <div
          onClick={() => setOpen(false)}
          className="absolute right-0 top-full z-20 mt-1 w-44 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-lg"
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** Vignette de secours (initiales sur fond coloré), même logique que pour une galerie sans
 * couverture (lib/galleryVisual.ts) : un projet BoothLeh n'a pas de photo de couverture
 * propre, on reprend donc le titre de sa galerie pour rester visuellement cohérent avec la
 * page Galeries. */
function ProjectPlaceholder({ title, className }: { title: string; className: string }) {
  return (
    <div
      className={`flex h-full w-full items-center justify-center font-serif font-semibold ${galleryColorForTitle(title)} ${className}`}
    >
      {galleryInitials(title)}
    </div>
  );
}

/**
 * Cartes "Modifier"/"Archiver" de /dashboard/boothleh (maquette BoothLeh-Projets, 14.1).
 * "Modifier" renomme le projet (PATCH /api/boothleh/projects/[id]), "Archiver" retire
 * l'étiquette BoothLeh sans rien supprimer (POST .../archive — voir src/lib/boothleh.ts).
 */
// Depuis le 9 décembre 2026 (section 14.8 du cahier des charges), la borne BoothLeh n'est
// plus un site séparé sur un autre port : le bouton pointe vers un chemin relatif de
// Pixleh lui-même (/boothleh/...), que next.config.js proxifie en coulisses vers le
// backend BoothLeh (voir BOOTHLEH_BACKEND_URL côté serveur). Le navigateur reste donc
// tout le temps sur le même port (3000) — plus besoin de variable publique ici.

export function BoothlehProjectsList({ initialProjects }: { initialProjects: BoothlehProjectItem[] }) {
  const [projects, setProjects] = useState(initialProjects);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("any");
  const [openFilter, setOpenFilter] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const filtersRowRef = useRef<HTMLDivElement>(null);

  // Un seul menu de filtre ouvert à la fois ; cliquer en dehors de la ligne de filtres le
  // referme (même logique que GalleriesListView.tsx).
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (filtersRowRef.current && !filtersRowRef.current.contains(e.target as Node)) {
        setOpenFilter(null);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Se souvient du dernier mode d'affichage choisi, d'une visite à l'autre.
  useEffect(() => {
    const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
    if (saved === "grid" || saved === "compact" || saved === "list") setViewMode(saved);
  }, []);

  function changeView(mode: ViewMode) {
    setViewMode(mode);
    window.localStorage.setItem(VIEW_STORAGE_KEY, mode);
  }

  function toggleFilter(id: string) {
    setOpenFilter((cur) => (cur === id ? null : id));
  }

  function startEdit(p: BoothlehProjectItem) {
    setEditingId(p.collectionId);
    setEditValue(p.projectName);
    setError(null);
  }

  async function saveEdit(collectionId: string) {
    const projectName = editValue.trim();
    if (!projectName) return;
    setBusyId(collectionId);
    setError(null);
    const res = await fetch(`/api/boothleh/projects/${collectionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectName }),
    });
    setBusyId(null);
    if (!res.ok) {
      setError("Impossible de renommer ce projet.");
      return;
    }
    setProjects((prev) => prev.map((p) => (p.collectionId === collectionId ? { ...p, projectName } : p)));
    setEditingId(null);
  }

  async function archive(p: BoothlehProjectItem) {
    if (!confirm(`Archiver « ${p.projectName} » ? La galerie et ses photos ne sont pas touchées.`)) return;
    setBusyId(p.collectionId);
    setError(null);
    const res = await fetch(`/api/boothleh/projects/${p.collectionId}/archive`, { method: "POST" });
    setBusyId(null);
    if (!res.ok) {
      setError("Impossible d'archiver ce projet.");
      return;
    }
    setProjects((prev) => prev.filter((x) => x.collectionId !== p.collectionId));
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (q && !p.projectName.toLowerCase().includes(q) && !p.galleryTitle.toLowerCase().includes(q)) return false;
      if (statusFilter === "linked" && !p.hasEvent) return false;
      if (statusFilter === "pending" && p.hasEvent) return false;
      return true;
    });
  }, [projects, search, statusFilter]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      if (sortOrder === "mostPhotos") return b.photoCount - a.photoCount;
      const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return sortOrder === "newest" ? -diff : diff;
    });
    return copy;
  }, [filtered, sortOrder]);

  const filtersActive = search.trim() !== "" || statusFilter !== "any";
  function resetFilters() {
    setSearch("");
    setStatusFilter("any");
    setOpenFilter(null);
  }

  if (projects.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
        Aucun projet BoothLeh pour le moment — cliquez sur « + Nouveau projet » pour en créer
        un.
      </div>
    );
  }

  function renderActions(p: BoothlehProjectItem, compact: boolean) {
    const btnClass = "rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50";
    const launchBtn = (
      <a
        href={`/boothleh/launch?gallery_id=${encodeURIComponent(p.galleryId)}&title=${encodeURIComponent(p.projectName)}${p.launchParams}`}
        target="_blank"
        rel="noopener noreferrer"
        className={`rounded-lg bg-amber-500 font-medium text-white hover:bg-amber-600 ${
          compact ? "px-2 py-1 text-[11px]" : "px-3 py-1.5 text-xs"
        }`}
      >
        Lancer la borne
      </a>
    );

    // En grille compacte (6 par ligne), les 5 actions complètes ne tiennent pas sur une
    // carte étroite sans la rendre très haute (cahier des charges BoothLeh 14.28) : seule
    // l'action principale reste visible, les 4 autres passent dans un menu "⋯" — rien n'est
    // retiré, juste replié, pour une vraie densité de 6 cartes par ligne.
    if (compact) {
      return (
        <div className="mt-2 flex items-center gap-1.5">
          {launchBtn}
          <OverflowMenu>
            <a
              href={`/boothleh/launch-live-view?gallery_id=${encodeURIComponent(p.galleryId)}&title=${encodeURIComponent(p.projectName)}${p.launchParams}`}
              target="_blank"
              rel="noopener noreferrer"
              className="block px-3 py-1.5 text-left text-xs text-gray-700 hover:bg-gray-50"
            >
              Live View
            </a>
            <Link
              href={`/dashboard/boothleh/${p.collectionId}`}
              className="block px-3 py-1.5 text-left text-xs text-gray-700 hover:bg-gray-50"
            >
              Réglages opérateur
            </Link>
            <button
              type="button"
              onClick={() => startEdit(p)}
              className="block w-full px-3 py-1.5 text-left text-xs text-gray-700 hover:bg-gray-50"
            >
              Modifier
            </button>
            <button
              type="button"
              disabled={busyId === p.collectionId}
              onClick={() => archive(p)}
              className="block w-full px-3 py-1.5 text-left text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Archiver
            </button>
          </OverflowMenu>
        </div>
      );
    }

    return (
      <div className="mt-3 flex flex-wrap gap-2">
        {launchBtn}
        <a
          href={`/boothleh/launch-live-view?gallery_id=${encodeURIComponent(p.galleryId)}&title=${encodeURIComponent(p.projectName)}${p.launchParams}`}
          target="_blank"
          rel="noopener noreferrer"
          className={btnClass}
        >
          Live View
        </a>
        {/* Cahier des charges BoothLeh 14.22 : reste dans l'écosystème Pixleh (pas de
            target, pas de redirection plein écran vers /boothleh/...) — route interne du
            dashboard qui embarque les réglages dans un iframe tout en gardant la
            sidebar/l'en-tête Pixleh (voir BoothlehOperatorSettings). */}
        <Link href={`/dashboard/boothleh/${p.collectionId}`} className={btnClass}>
          Réglages opérateur
        </Link>
        <button type="button" onClick={() => startEdit(p)} className={btnClass}>
          Modifier
        </button>
        <button
          type="button"
          disabled={busyId === p.collectionId}
          onClick={() => archive(p)}
          className={`${btnClass} disabled:opacity-50`}
        >
          Archiver
        </button>
      </div>
    );
  }

  function renderEditForm(p: BoothlehProjectItem) {
    return (
      <div className="space-y-2">
        <input
          autoFocus
          className="input"
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && saveEdit(p.collectionId)}
        />
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busyId === p.collectionId}
            onClick={() => saveEdit(p.collectionId)}
            className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700 disabled:opacity-50"
          >
            Enregistrer
          </button>
          <button
            type="button"
            onClick={() => setEditingId(null)}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-50"
          >
            Annuler
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-red-600">{error}</p>}

      {/* Barre d'outils : recherche, tri, bascule d'affichage — même disposition que la
          page "Galeries" de Pixleh (GalleriesListView.tsx). */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-gray-500">
          {sorted.length === projects.length
            ? `${projects.length} projet${projects.length > 1 ? "s" : ""}`
            : `${sorted.length} / ${projects.length} projet${projects.length > 1 ? "s" : ""}`}
        </p>

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-gray-200 bg-gray-50 p-1">
          {searchOpen ? (
            <div className="relative">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400">
                <SearchIcon />
              </span>
              <input
                autoFocus
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onBlur={() => {
                  if (!search.trim()) setSearchOpen(false);
                }}
                placeholder="Rechercher un projet…"
                className="h-8 w-44 rounded-lg border border-gray-200 bg-white pl-8 pr-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              title="Rechercher un projet"
              className="rounded-lg p-1.5 text-gray-500 hover:bg-white hover:text-gray-700"
            >
              <SearchIcon />
            </button>
          )}

          <span className="mx-0.5 h-5 w-px shrink-0 bg-gray-200" aria-hidden="true" />

          <select
            className="h-8 rounded-lg border-0 bg-transparent px-2 text-sm text-gray-700 hover:bg-white focus:outline-none focus:ring-1 focus:ring-brand-500"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as SortOrder)}
          >
            <option value="newest">Plus récent</option>
            <option value="oldest">Plus ancien</option>
            <option value="mostPhotos">Nombre de photos</option>
          </select>

          <span className="mx-0.5 h-5 w-px shrink-0 bg-gray-200" aria-hidden="true" />

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => changeView("grid")}
              title="Grille (4 par ligne)"
              className={`rounded-lg p-1.5 ${viewMode === "grid" ? "bg-gray-900 text-white" : "text-gray-500 hover:bg-white"}`}
            >
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                <rect x="2" y="2" width="7" height="7" rx="1" fill="currentColor" />
                <rect x="11" y="2" width="7" height="7" rx="1" fill="currentColor" />
                <rect x="2" y="11" width="7" height="7" rx="1" fill="currentColor" />
                <rect x="11" y="11" width="7" height="7" rx="1" fill="currentColor" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => changeView("compact")}
              title="Grille compacte (6 par ligne)"
              className={`rounded-lg p-1.5 ${viewMode === "compact" ? "bg-gray-900 text-white" : "text-gray-500 hover:bg-white"}`}
            >
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                <rect x="1.5" y="4.5" width="5" height="5" rx="1" fill="currentColor" />
                <rect x="7.5" y="4.5" width="5" height="5" rx="1" fill="currentColor" />
                <rect x="13.5" y="4.5" width="5" height="5" rx="1" fill="currentColor" />
                <rect x="1.5" y="10.5" width="5" height="5" rx="1" fill="currentColor" />
                <rect x="7.5" y="10.5" width="5" height="5" rx="1" fill="currentColor" />
                <rect x="13.5" y="10.5" width="5" height="5" rx="1" fill="currentColor" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => changeView("list")}
              title="Liste"
              className={`rounded-lg p-1.5 ${viewMode === "list" ? "bg-gray-900 text-white" : "text-gray-500 hover:bg-white"}`}
            >
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                <rect x="2" y="3" width="16" height="3" rx="1" fill="currentColor" />
                <rect x="2" y="8.5" width="16" height="3" rx="1" fill="currentColor" />
                <rect x="2" y="14" width="16" height="3" rx="1" fill="currentColor" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Filtre par statut — même pilule + menu déroulant que la page Galeries. */}
      <div ref={filtersRowRef} className="flex flex-wrap items-center gap-2">
        <FilterChip id="status" label="Statut" active={statusFilter !== "any"} openId={openFilter} onToggle={toggleFilter}>
          <div className="py-1">
            <ListOption
              label="Tous les statuts"
              selected={statusFilter === "any"}
              onClick={() => {
                setStatusFilter("any");
                setOpenFilter(null);
              }}
            />
            <ListOption
              label="Événement lié"
              selected={statusFilter === "linked"}
              onClick={() => {
                setStatusFilter("linked");
                setOpenFilter(null);
              }}
            />
            <ListOption
              label="En attente d'un événement"
              selected={statusFilter === "pending"}
              onClick={() => {
                setStatusFilter("pending");
                setOpenFilter(null);
              }}
            />
          </div>
        </FilterChip>

        {filtersActive && (
          <button type="button" onClick={resetFilters} className="text-sm text-gray-500 underline-offset-2 hover:underline">
            Réinitialiser
          </button>
        )}
      </div>

      {sorted.length === 0 && (
        <div className="rounded-2xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
          Aucun projet ne correspond à ces filtres.
        </div>
      )}

      {sorted.length > 0 && (viewMode === "grid" || viewMode === "compact") && (
        <div
          className={`grid gap-3 ${
            viewMode === "compact" ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
          }`}
        >
          {sorted.map((p) => (
            <div key={p.collectionId} className={`rounded-xl border border-gray-200 bg-white ${viewMode === "compact" ? "p-2.5" : "p-4"}`}>
              {editingId === p.collectionId ? (
                renderEditForm(p)
              ) : (
                <>
                  {viewMode === "compact" && (
                    <div className="mb-2 h-16 w-full overflow-hidden rounded-lg">
                      <ProjectPlaceholder title={p.galleryTitle} className="text-sm" />
                    </div>
                  )}
                  <p className={`truncate font-medium text-gray-900 ${viewMode === "compact" ? "text-xs" : ""}`}>
                    {p.projectName}
                  </p>
                  <p className={`mt-0.5 truncate text-gray-500 ${viewMode === "compact" ? "text-[10px]" : "text-xs"}`}>
                    Galerie : {p.galleryTitle}
                  </p>
                  <div className={`mt-2 flex flex-wrap items-center gap-1.5 ${viewMode === "compact" ? "text-[10px]" : "text-xs"}`}>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-600">
                      {p.photoCount} photo{p.photoCount > 1 ? "s" : ""}
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${p.hasEvent ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${statusDotColor(p.hasEvent)}`} />
                      {statusLabel(p.hasEvent)}
                    </span>
                  </div>
                  {viewMode !== "compact" && <p className="mt-1 text-[11px] text-gray-400">{formatDate(p.createdAt)}</p>}
                  {renderActions(p, viewMode === "compact")}
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {sorted.length > 0 && viewMode === "list" && (
        <div className="divide-y divide-gray-100 rounded-xl border border-gray-200">
          {sorted.map((p) => (
            <div key={p.collectionId} className="p-4">
              {editingId === p.collectionId ? (
                renderEditForm(p)
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg">
                      <ProjectPlaceholder title={p.galleryTitle} className="text-sm" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-gray-900">
                        {p.projectName}
                        {/* Nom de la galerie à côté du nom du projet (demandé par Adriel le
                            28/12/2026, UX) : plusieurs projets peuvent désormais partager le
                            même nom entre galeries différentes (sessions BoothLeh nommées par
                            galerie), donc le nom seul ne suffit plus à identifier un projet en
                            un coup d'œil dans la vue liste — déjà présent en vue grille/compacte
                            ("Galerie : {galleryTitle}" juste en dessous), manquant seulement ici. */}
                        <span className="ml-1.5 font-normal text-gray-400">· {p.galleryTitle}</span>
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-gray-500">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${statusDotColor(p.hasEvent)}`} />
                        {statusLabel(p.hasEvent)} · {p.photoCount} photo{p.photoCount > 1 ? "s" : ""} · {formatDate(p.createdAt)}
                      </p>
                    </div>
                  </div>
                  {renderActions(p, false)}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
