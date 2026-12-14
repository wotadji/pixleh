/**
 * Notifie le backend BoothLeh qu'une photo vient d'atterrir dans le set "BoothLeh" d'une
 * galerie, pour indexation immédiate (reconnaissance faciale) — voir cahier des charges
 * BoothLeh section 14.9. Remplace l'attente d'une synchro complète au clic "Lancer la
 * borne" (14.7/14.8) par une indexation au fil de l'eau, dès l'upload, que la photo vienne
 * de l'app opérateur BoothLeh (POST /api/public/galleries/[id]/photos) ou d'un upload
 * classique dans le studio Pixleh avec le set "BoothLeh" sélectionné
 * (POST /api/galleries/[id]/photos) — c'est le scénario "je shoote, je sauvegarde
 * directement dans la galerie" décrit par Adriel, qui ne passe jamais par l'app opérateur.
 *
 * Best-effort et non bloquant par construction : cette fonction n'est jamais `await`ée par
 * ses appelants — un échec (borne éteinte, backend BoothLeh non démarré...) ne doit jamais
 * ralentir ni faire échouer un upload de photo. Au pire, la synchro de secours au clic
 * "Lancer la borne" (sync_photos_from_pixleh, 14.7) rattrapera cette photo plus tard.
 *
 * BOOTHLEH_BACKEND_SOCKET / BOOTHLEH_BACKEND_URL sont des variables serveur UNIQUES pour
 * tout le déploiement Pixleh (pas une par studio) : limitation connue, cohérente avec le
 * reste de l'architecture du proxy (voir server.js, cahier des charges 14.8) qui suppose
 * elle aussi un unique backend BoothLeh — à revoir le jour où plusieurs studios utilisent
 * BoothLeh simultanément depuis des lieux différents (chantier multi-studio, pas fait ici).
 *
 * Utilise http.request (pas fetch) pour pouvoir cibler un SOCKET UNIX en production (voir
 * server.js et BoothLeh/claude/boothleh-architecture-agent-central.md, 14/12/2026) : fetch()
 * ne sait pas se connecter à un fichier socket via une simple URL. BOOTHLEH_BACKEND_SOCKET
 * est utilisé en priorité s'il est défini ; sinon on retombe sur BOOTHLEH_BACKEND_URL
 * (host:port classique, pratique en développement local).
 */
import http from "http";
import { signWebhookBody } from "@/lib/boothlehAuth";

export function notifyBoothlehPhotoAdded(galleryId: string, photoId: string): void {
  const socketPath = process.env.BOOTHLEH_BACKEND_SOCKET;
  const backendUrl = process.env.BOOTHLEH_BACKEND_URL;
  if (!socketPath && !backendUrl) return;

  // Signature HMAC (12/12/2026, voir audit BoothLeh et src/lib/boothlehAuth.ts) : calculée
  // sur le corps EXACT envoyé ci-dessous, BoothLeh vérifie sur les octets bruts reçus avant
  // tout parsing JSON — body doit donc rester la même chaîne des deux côtés de cet appel.
  const body = JSON.stringify({ galleryId, photoId });
  const signature = signWebhookBody(body);
  const headers: http.OutgoingHttpHeaders = {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(body),
    ...(signature ? { "X-BoothLeh-Signature": signature } : {}),
  };

  let options: http.RequestOptions;
  if (socketPath) {
    options = { socketPath, path: "/webhooks/pixleh-photo-added", method: "POST", headers, timeout: 5000 };
  } else {
    const target = new URL(`${(backendUrl as string).replace(/\/$/, "")}/webhooks/pixleh-photo-added`);
    options = {
      hostname: target.hostname,
      port: target.port || 80,
      path: target.pathname,
      method: "POST",
      headers,
      timeout: 5000,
    };
  }

  const req = http.request(options, (res) => {
    // On ne lit jamais la réponse : best-effort par design, voir docstring ci-dessus.
    res.resume();
  });
  req.on("error", () => {
    // Silencieux par design, voir docstring ci-dessus.
  });
  req.on("timeout", () => req.destroy());
  req.write(body);
  req.end();
}
