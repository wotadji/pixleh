import { createHmac } from "crypto";

/**
 * Signe les liens de lancement BoothLeh (/boothleh/launch, /boothleh/launch-operateur,
 * /boothleh/launch-live-view) et le webhook pixleh-photo-added avec un secret partagé entre
 * Pixleh et le backend BoothLeh (BOOTHLEH_SHARED_SECRET, à configurer IDENTIQUEMENT des deux
 * côtés — voir .env.example ici et BoothLeh/.env.example côté backend).
 *
 * Ferme la faille documentée dans l'audit BoothLeh du 12/12/2026 : jusqu'ici, ces routes
 * BoothLeh ne vérifiaient absolument rien — n'importe qui connaissant ou devinant un
 * gallery_id pouvait les appeler directement, sans jamais passer par le dashboard Pixleh
 * (ni par les vérifications d'accès studio déjà faites ici, côté serveur, avant de construire
 * ces liens).
 *
 * BOOTHLEH_SHARED_SECRET est une variable SERVEUR (jamais NEXT_PUBLIC_) : ce module ne doit
 * donc être importé que depuis du code qui s'exécute côté serveur (Server Component, route
 * handler) — jamais depuis un composant "use client". Tant qu'elle n'est pas configurée,
 * signLaunchParams renvoie une chaîne vide (pas de sig/expires ajoutés) et signWebhookBody
 * renvoie null : comportement identique à avant cette fonctionnalité, pour ne rien casser
 * tant que le secret n'a pas été généré/collé des deux côtés (BoothLeh applique la même
 * tolérance, voir main.py).
 */

const LAUNCH_LINK_TTL_SECONDS = 300; // 5 minutes : au-delà, le lien doit être régénéré

/** Suffixe de query string (`&expires=...&sig=...`) à ajouter à une URL /boothleh/launch*
 * déjà construite avec son gallery_id — ou chaîne vide si BOOTHLEH_SHARED_SECRET n'est pas
 * configuré (voir docstring de fichier ci-dessus). */
export function signLaunchParams(galleryId: string): string {
  const secret = process.env.BOOTHLEH_SHARED_SECRET;
  if (!secret) return "";
  const expires = Math.floor(Date.now() / 1000) + LAUNCH_LINK_TTL_SECONDS;
  const sig = createHmac("sha256", secret).update(`${galleryId}:${expires}`).digest("hex");
  return `&expires=${expires}&sig=${sig}`;
}

/** Valeur à poser dans l'en-tête X-BoothLeh-Signature du webhook pixleh-photo-added — ou
 * null si BOOTHLEH_SHARED_SECRET n'est pas configuré (le webhook part alors sans en-tête,
 * comme avant cette fonctionnalité). `rawBody` doit être EXACTEMENT la chaîne envoyée comme
 * corps de la requête (BoothLeh vérifie la signature sur les octets bruts, avant parsing
 * JSON) — voir boothlehWebhook.ts. */
export function signWebhookBody(rawBody: string): string | null {
  const secret = process.env.BOOTHLEH_SHARED_SECRET;
  if (!secret) return null;
  return "sha256=" + createHmac("sha256", secret).update(rawBody).digest("hex");
}
