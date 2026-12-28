"use client";

import { useState } from "react";
import Link from "next/link";
import { useSetBreadcrumbExtra } from "@/components/studio/BreadcrumbContext";

/**
 * "Réglages" globaux BoothLeh (connexion du compte Pixleh côté agent + pairing de l'agent
 * caméra) — demandé par Adriel le 28/12/2026 : "pourquoi ne pas mettre tout ceci dans cette
 * page à côté de nouveau projet, mettre un bouton réglages tout en restant dans
 * l'écosystème pixleh" (jusqu'ici il fallait ouvrir /boothleh/reglages.html séparément, hors
 * de l'habillage Pixleh). Même motif que BoothlehOperatorSettings (14.22) : seul le CONTENU
 * vient de BoothLeh via un iframe, la sidebar/en-tête/fil d'Ariane restent ceux de Pixleh.
 *
 * Contrairement à /dashboard/boothleh/[id] (réglages d'UN projet, besoin d'un gallery_id
 * signé via signLaunchParams), reglages.html est une page globale à l'instance BoothLeh
 * (connexion compte Pixleh + pairing agent caméra, pas liée à une galerie précise) : pas de
 * paramètre signé nécessaire, un simple ?embedded=1 suffit (même origine via le proxy
 * /boothleh/* de next.config.js / server.js, donc son propre ADMIN_TOKEN local reste
 * mémorisé en localStorage comme en usage autonome).
 */
export function BoothlehGlobalSettings() {
  useSetBreadcrumbExtra("Réglages");
  const [loaded, setLoaded] = useState(false);
  const iframeSrc = "/boothleh/reglages.html?embedded=1";

  return (
    <div>
      <Link
        href="/dashboard/boothleh"
        className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
      >
        ← Mes projets BoothLeh
      </Link>

      <h1 className="mt-2 font-serif text-2xl font-semibold text-gray-900 dark:text-gray-100">
        Réglages BoothLeh
      </h1>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        Connexion du compte Pixleh et de l'appareil photo (agent) utilisés par la borne.
      </p>

      <div className="relative mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        {!loaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-white dark:bg-gray-900">
            <p className="text-sm text-gray-400">Chargement des réglages…</p>
          </div>
        )}
        <iframe
          key={iframeSrc}
          src={iframeSrc}
          title="Réglages BoothLeh"
          onLoad={() => setLoaded(true)}
          className="h-[calc(100vh-260px)] min-h-[700px] w-full"
        />
      </div>
    </div>
  );
}
