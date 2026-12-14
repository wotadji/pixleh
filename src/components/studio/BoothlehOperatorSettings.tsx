"use client";

import { useState } from "react";
import Link from "next/link";
import { useSetBreadcrumbExtra } from "@/components/studio/BreadcrumbContext";

export interface BoothlehProjectSettingsItem {
  collectionId: string;
  projectName: string;
  galleryId: string;
  galleryTitle: string;
  gallerySlug: string;
  hasEvent: boolean;
}

/**
 * Contenu de /dashboard/boothleh/[id] (cahier des charges BoothLeh 14.22) : les réglages
 * d'un projet (Envoi des photos / Cadre photo / Retouche automatique, voir 14.16-14.20)
 * affichés SANS quitter l'écosystème Pixleh — la sidebar, l'en-tête et le fil d'Ariane
 * viennent de dashboard/layout.tsx comme pour toute autre page du dashboard, exactement
 * comme demandé par Adriel.
 *
 * Le contenu lui-même reste un iframe vers /boothleh/launch-operateur (le même chemin que
 * l'ancien bouton "Réglages opérateur" utilisait en redirection plein écran, 14.19/14.21) :
 * next.config.js le proxifie en coulisses vers le backend BoothLeh (14.8), qui redirige en
 * interne vers operateur.html?event=<id> (créant/retrouvant l'événement au passage) — le
 * navigateur suit cette redirection À L'INTÉRIEUR du cadre de l'iframe, donc jamais vu par
 * l'utilisateur comme une navigation. On conserve ainsi tel quel tout le travail de design
 * et de logique déjà fait côté BoothLeh (toggles, curseurs façon Lightroom, galerie de
 * templates, aperçu e-mail — 14.16 à 14.20), sans aucune régression.
 */
export function BoothlehOperatorSettings({
  project,
  studioName,
  launchParams,
}: {
  project: BoothlehProjectSettingsItem;
  /** Nom du studio Pixleh connecté (cahier des charges BoothLeh 14.23), transmis à la page
   * BoothLeh embarquée pour qu'elle affiche "Envoyé par <vrai nom> via BoothLeh" dans
   * l'aperçu d'e-mail plutôt qu'un texte générique. */
  studioName?: string;
  /** Suffixe de query string signé côté serveur (voir src/lib/boothlehAuth.ts,
   * signLaunchParams), ajouté le 12/12/2026 — ce composant est "use client" et ne doit
   * jamais voir BOOTHLEH_SHARED_SECRET lui-même. */
  launchParams: string;
}) {
  useSetBreadcrumbExtra(project.projectName);
  const [loaded, setLoaded] = useState(false);

  // `embedded=1` (14.23) : signale à operateur.html qu'il est affiché dans l'écosystème
  // Pixleh, pour qu'il masque sa propre barre de navigation (logo + retour), redondante
  // avec le fil d'Ariane/le lien "Mes projets BoothLeh" déjà présents sur cette page.
  const iframeSrc = `/boothleh/launch-operateur?gallery_id=${encodeURIComponent(project.galleryId)}&title=${encodeURIComponent(project.projectName)}&embedded=1${studioName ? `&studio_name=${encodeURIComponent(studioName)}` : ""}${launchParams}`;

  return (
    <div>
      <Link
        href="/dashboard/boothleh"
        className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
      >
        ← Mes projets BoothLeh
      </Link>

      <div className="mt-2 flex items-center justify-between">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-gray-900 dark:text-gray-100">
            Réglages opérateur — {project.projectName}
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Galerie : {project.galleryTitle} ·{" "}
            {project.hasEvent ? "Événement lié" : "En attente d'un événement"}
          </p>
        </div>
      </div>

      <div className="relative mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        {!loaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-white dark:bg-gray-900">
            <p className="text-sm text-gray-400">Chargement des réglages…</p>
          </div>
        )}
        <iframe
          key={iframeSrc}
          src={iframeSrc}
          title={`Réglages opérateur — ${project.projectName}`}
          onLoad={() => setLoaded(true)}
          className="h-[calc(100vh-260px)] min-h-[700px] w-full"
        />
      </div>
    </div>
  );
}
