"use client";

import { useEffect, useRef, useState } from "react";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

interface ClientOption {
  id: string;
  name: string;
}

interface GalleryResult {
  id: string;
  title: string;
  slug: string;
  photoCount: number;
  createdAt: string;
  hasBoothlehProject: boolean;
}

type Tab = "existing" | "new";

/**
 * "Nouveau projet" BoothLeh — sélecteur hybride (maquette BoothLeh-Nouveau-Projet, cahier des
 * charges BoothLeh 14.1/14.4/14.5) : "Galerie existante" (recherche + liste filtrée, pour
 * rester utilisable avec un grand nombre de galeries — 14.4) ou "Nouvelle galerie" (mêmes
 * champs que /dashboard/galleries/new : Titre, Client, Catégorie/tag).
 */
export function NewBoothlehProjectForm({ existingTags = [] }: { existingTags?: string[] }) {
  const [tab, setTab] = useState<Tab>("existing");
  const [projectName, setProjectName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // --- Onglet "Galerie existante" -----------------------------------------------------
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GalleryResult[]>([]);
  const [total, setTotal] = useState(0);
  const [searching, setSearching] = useState(false);
  const [selectedGalleryId, setSelectedGalleryId] = useState<string | null>(null);
  const [selectedGalleryTitle, setSelectedGalleryTitle] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // --- Photo de couverture du projet (maquette BoothLeh-Nouveau-Projet, cahier des charges
  // BoothLeh 14.10) — uniquement pour "Galerie existante" : une nouvelle galerie n'a encore
  // aucune photo au moment de la création.
  const [galleryPhotos, setGalleryPhotos] = useState<{ id: string; thumbUrl: string }[]>([]);
  const [galleryPhotosTotal, setGalleryPhotosTotal] = useState(0);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [coverPhotoId, setCoverPhotoId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedGalleryId) {
      setGalleryPhotos([]);
      setGalleryPhotosTotal(0);
      setCoverPhotoId(null);
      return;
    }
    let cancelled = false;
    setLoadingPhotos(true);
    fetch(`/api/boothleh/galleries/${selectedGalleryId}/photos?limit=20`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setGalleryPhotos(d.photos || []);
        setGalleryPhotosTotal(d.total || 0);
        setCoverPhotoId(d.coverPhotoId || d.photos?.[0]?.id || null);
      })
      .catch(() => {
        if (!cancelled) {
          setGalleryPhotos([]);
          setGalleryPhotosTotal(0);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPhotos(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedGalleryId]);

  useEffect(() => {
    if (tab !== "existing") return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/boothleh/galleries?q=${encodeURIComponent(query)}&limit=20`);
        const data = await res.json();
        setResults(data.galleries || []);
        setTotal(data.total || 0);
      } catch {
        // Recherche best-effort : une erreur réseau laisse juste la liste vide, pas bloquant.
      }
      setSearching(false);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, tab]);

  // --- Onglet "Nouvelle galerie" -------------------------------------------------------
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [newClientId, setNewClientId] = useState("");
  const [newCategoryTag, setNewCategoryTag] = useState("");

  useEffect(() => {
    fetch("/api/clients")
      .then((r) => r.json())
      .then((d) => setClients(d.clients || []))
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (tab === "existing" && !selectedGalleryId) {
      setError("Sélectionnez une galerie, ou passez à l'onglet « Nouvelle galerie ».");
      return;
    }
    if (tab === "new" && !newTitle.trim()) {
      setError("Le titre de la galerie est requis.");
      return;
    }

    setLoading(true);
    const payload =
      tab === "existing"
        ? {
            galleryId: selectedGalleryId,
            projectName: projectName.trim() || undefined,
            coverPhotoId: coverPhotoId || undefined,
          }
        : {
            title: newTitle.trim(),
            clientId: newClientId || undefined,
            categoryTag: newCategoryTag.trim() || undefined,
            projectName: projectName.trim() || undefined,
          };

    const res = await fetch("/api/boothleh/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setLoading(false);
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setError(typeof data?.error === "string" ? data.error : "Impossible de créer ce projet.");
      return;
    }
    // 28/12/2026 (bug signalé par Adriel, toujours présent après un premier essai avec
    // router.refresh()+router.push() ET un revalidatePath côté serveur) : le vrai coupable
    // est le ROUTER CACHE CLIENT de Next.js (distinct du cache serveur que revalidatePath
    // invalide) — /dashboard/boothleh avait déjà été visité juste avant (clic sur
    // "+ Nouveau projet" pour arriver ici), donc le navigateur en garde une copie en
    // mémoire ; router.refresh() ne revalide que la page COURANTE (/new), jamais la
    // destination, et router.push() réutilise donc cette copie périmée sans repasser par
    // le serveur, quoi que revalidatePath ait invalidé côté serveur entre-temps. Seule une
    // vraie navigation complète du navigateur (pas le routeur client de Next) vide ce
    // cache à coup sûr.
    window.location.href = "/dashboard/boothleh";
  }

  return (
    <div className="max-w-3xl">
      <h1 className="font-serif text-2xl font-semibold">Nouveau projet BoothLeh</h1>
      <p className="mt-1 text-sm text-gray-500">
        Un projet BoothLeh ajoute un set « BoothLeh » à une galerie Pixleh — c'est lui qui
        recevra les photos de la borne.
      </p>

      <div className="mt-5 inline-flex rounded-lg border border-gray-200 bg-gray-50 p-1 text-sm">
        <button
          type="button"
          onClick={() => setTab("existing")}
          className={`rounded-md px-3 py-1.5 font-medium ${
            tab === "existing" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
          }`}
        >
          Galerie existante
        </button>
        <button
          type="button"
          onClick={() => setTab("new")}
          className={`rounded-md px-3 py-1.5 font-medium ${
            tab === "new" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
          }`}
        >
          Nouvelle galerie
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {tab === "existing" ? (
          // Grid 2 colonnes à partir de lg : liste de galeries à gauche (largeur fixe), photo
          // de couverture à droite — exploite l'espace libre à droite sur grand écran plutôt
          // que d'empiler les deux et forcer un défilement (retour utilisateur du 12/12/2026).
          // En dessous de lg, comportement inchangé : tout s'empile dans une seule colonne.
          <div className="lg:grid lg:grid-cols-[320px_1fr] lg:items-start lg:gap-6">
            <div>
              <label className="mb-1 block text-sm font-medium">Rechercher une galerie</label>
              <input
                className="input"
                placeholder="Titre de la galerie..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedGalleryId(null);
                  setSelectedGalleryTitle(null);
                }}
              />
              <p className="mt-1 text-xs text-gray-500">
                {searching ? "Recherche..." : `${results.length} / ${total} galerie(s)`}
              </p>
              <div className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">
                {results.map((g) => {
                  const disabled = g.hasBoothlehProject;
                  const selected = selectedGalleryId === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setSelectedGalleryId(g.id);
                        setSelectedGalleryTitle(g.title);
                      }}
                      className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                        disabled
                          ? "cursor-not-allowed border-gray-200 bg-gray-50 opacity-50"
                          : selected
                          ? "border-brand-600 bg-[#f3effb]"
                          : "border-gray-200 hover:border-brand-600"
                      }`}
                    >
                      <span className="flex-1 truncate font-medium">{g.title}</span>
                      <span className="shrink-0 text-xs text-gray-400">{g.photoCount} photo(s)</span>
                      {disabled && (
                        <span className="shrink-0 rounded-full bg-[#efeaf9] px-2 py-0.5 text-[11px] font-medium text-brand-700">
                          Projet BoothLeh déjà créé
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {results.length === 0 && !searching && (
                <p className="mt-2 text-xs text-gray-500">
                  Aucune galerie ne correspond ? Utilisez plutôt l'onglet « Nouvelle galerie ».
                </p>
              )}
              {selectedGalleryTitle && (
                <p className="mt-3 rounded-lg bg-[#f3effb] px-3 py-2 text-xs text-brand-700">
                  Un set « BoothLeh » sera ajouté à « {selectedGalleryTitle} », sans toucher à ses
                  photos existantes.
                </p>
              )}
            </div>

            {selectedGalleryId && (loadingPhotos || galleryPhotos.length > 0) && (
              <div className="mt-4 lg:mt-0">
                <label className="mb-1.5 block text-sm font-medium">Photo de couverture du projet</label>
                {loadingPhotos ? (
                  <p className="text-xs text-gray-500">Chargement des photos...</p>
                ) : (
                  <div className="grid grid-cols-5 gap-1.5 lg:grid-cols-6">
                    {galleryPhotos.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setCoverPhotoId(p.id)}
                        className={`relative aspect-square overflow-hidden rounded-md border-2 ${
                          coverPhotoId === p.id ? "border-brand-600" : "border-transparent hover:border-gray-300"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.thumbUrl} alt="" className="h-full w-full object-cover" />
                        {coverPhotoId === p.id && (
                          <span className="absolute right-1 top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-brand-600">
                            <svg width="8" height="8" viewBox="0 0 14 14">
                              <path d="M1 7l4 4 8-8" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </span>
                        )}
                      </button>
                    ))}
                    {galleryPhotosTotal > galleryPhotos.length && (
                      <div className="flex aspect-square items-center justify-center rounded-md bg-gray-100 text-xs font-semibold text-gray-400">
                        +{galleryPhotosTotal - galleryPhotos.length}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-sm font-medium">Titre</label>
              <input
                required
                className="input"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Client (optionnel)</label>
              <SearchableSelect
                value={newClientId}
                onChange={setNewClientId}
                placeholder="Aucun client"
                searchPlaceholder="Rechercher..."
                emptyOptionLabel="Aucun client"
                options={clients.map((c) => ({ value: c.id, label: c.name }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Catégorie / tag (optionnel)</label>
              <input
                type="text"
                className="input"
                placeholder="Ex : Mariage"
                value={newCategoryTag}
                onChange={(e) => setNewCategoryTag(e.target.value)}
                list="new-boothleh-category-tag-options"
                autoComplete="off"
              />
              <datalist id="new-boothleh-category-tag-options">
                {existingTags.map((tag) => (
                  <option key={tag} value={tag} />
                ))}
              </datalist>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {["anniversaire", "CORPORATE", "SHOOTING", "WEDDING"].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setNewCategoryTag(chip)}
                    className="rounded-full border border-gray-200 px-2.5 py-1 text-xs text-gray-600 hover:border-brand-600 hover:text-brand-700"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <div>
          <label className="mb-1 block text-sm font-medium">Nom du projet BoothLeh (optionnel)</label>
          <input
            type="text"
            className="input"
            placeholder="BoothLeh"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
          />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {loading ? "Création..." : "Créer le projet"}
        </button>
      </form>
    </div>
  );
}
