/**
 * Serveur personnalisé pour Next.js.
 *
 * Nécessaire pour un déploiement via "Setup Node.js App" de cPanel (Passenger),
 * qui attend un fichier d'entrée Node classique plutôt que la CLI `next start`.
 * Passenger fournit le port via la variable d'environnement PORT.
 *
 * En local ou sur un VPS, vous pouvez aussi lancer directement `npm run start:next`.
 *
 * --- Proxy vers le backend BoothLeh (14/12/2026) ---
 * Tout ce qui passe par /boothleh/* (pages HTML, API, et la connexion WebSocket de
 * l'agent caméra local à /boothleh/ws/agent) est relayé en coulisses vers le backend
 * BoothLeh (FastAPI, voir BoothLeh/claude/boothleh-architecture-agent-central.md).
 * Ça remplace l'ancien rewrite déclaratif de next.config.js (9/12/2026) : celui-ci ne
 * savait proxifier que des requêtes HTTP classiques vers un host:port, alors qu'il faut
 * désormais :
 *   1. Pouvoir cibler un SOCKET UNIX plutôt qu'un port réseau — en production, cet
 *      hébergement mutualisé limite à un seul port TCP ouvrable par compte (déjà pris par
 *      ce serveur Next.js lui-même, voir le document ci-dessus, section "piège port
 *      réseau") : BoothLeh y écoute donc sur un fichier socket, pas un port.
 *   2. Relayer aussi les connexions WebSocket (upgrade HTTP) de l'agent caméra — chose que
 *      le mécanisme "rewrites" de Next.js ne sait pas faire du tout (limitation connue de
 *      Next.js, pas de ce projet).
 * BOOTHLEH_BACKEND_SOCKET (chemin absolu du fichier .sock) est utilisé en priorité s'il est
 * défini ; sinon on retombe sur BOOTHLEH_BACKEND_URL (host:port classique), pour permettre
 * de développer en local sans faire tourner BoothLeh sur un socket Unix.
 */
const { createServer } = require("http");
const http = require("http");
const net = require("net");
const { parse } = require("url");
const { loadEnvConfig } = require("@next/env");

// Charge .env/.env.production/.env.local EXPLICITEMENT ici, tout de suite, avant de lire
// la moindre variable d'environnement custom (BOOTHLEH_BACKEND_SOCKET plus bas) — bug réel
// trouvé le 17/12/2026 : Next.js charge ces fichiers lui-même, mais pas forcément avant que
// ce script n'ait déjà lu process.env.BOOTHLEH_BACKEND_SOCKET dans une constante figée au
// chargement du module, ce qui le laissait vide pour toute la durée de vie du process (la
// valeur de repli http://127.0.0.1:8000 était alors utilisée à la place, silencieusement).
// loadEnvConfig ne fait rien si une variable est déjà définie, donc appeler ceci ici n'a
// aucun effet de bord négatif même si Next.js refait le même chargement plus tard.
loadEnvConfig(__dirname);

const next = require("next");

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOST || "0.0.0.0";
const port = parseInt(process.env.PORT || "3000", 10);

// dir: __dirname est nécessaire pour que Next.js retrouve le dossier .next même
// quand le script est lancé avec un répertoire de travail différent de celui de
// l'app (cas du "NodeJS Selector" du panel d'hébergement, qui ne se place pas
// forcément dans le dossier de l'app avant d'exécuter server.js).
const app = next({ dev, hostname, port, dir: __dirname });
const handle = app.getRequestHandler();

const BOOTHLEH_PREFIX = "/boothleh";
const BOOTHLEH_SOCKET_PATH = process.env.BOOTHLEH_BACKEND_SOCKET || "";
const BOOTHLEH_BACKEND_URL = process.env.BOOTHLEH_BACKEND_URL || "http://127.0.0.1:8000";

function resolveBoothlehTarget() {
  if (BOOTHLEH_SOCKET_PATH) {
    return { socketPath: BOOTHLEH_SOCKET_PATH };
  }
  const parsed = new URL(BOOTHLEH_BACKEND_URL);
  return { host: parsed.hostname, port: Number(parsed.port) || 80 };
}

function isBoothlehPath(url) {
  return url === BOOTHLEH_PREFIX || url.startsWith(`${BOOTHLEH_PREFIX}/`) || url.startsWith(`${BOOTHLEH_PREFIX}?`);
}

// Ne retire QUE le préfixe /boothleh : les routes du backend restent exactement celles de
// main.py (ex. /boothleh/api/events -> /api/events, /boothleh/ws/agent -> /ws/agent).
function stripBoothlehPrefix(url) {
  const rest = url.slice(BOOTHLEH_PREFIX.length);
  return rest === "" || rest.startsWith("?") ? `/${rest}` : rest;
}

function proxyHttpToBoothleh(req, res) {
  const target = resolveBoothlehTarget();
  const proxyReq = http.request(
    {
      ...target,
      method: req.method,
      path: stripBoothlehPrefix(req.url),
      headers: req.headers,
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res);
    }
  );
  proxyReq.on("error", (err) => {
    // eslint-disable-next-line no-console
    console.error("[boothleh-proxy] backend HTTP injoignable:", err.message);
    if (!res.headersSent) {
      res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
    }
    res.end("Bad Gateway : le service BoothLeh est actuellement injoignable.");
  });
  req.pipe(proxyReq);
}

function proxyUpgradeToBoothleh(req, socket, head) {
  const target = resolveBoothlehTarget();
  const upstream = target.socketPath
    ? net.connect({ path: target.socketPath })
    : net.connect({ host: target.host, port: target.port });

  upstream.on("error", (err) => {
    // eslint-disable-next-line no-console
    console.error("[boothleh-proxy] backend WebSocket injoignable:", err.message);
    socket.destroy();
  });
  socket.on("error", () => upstream.destroy());

  upstream.on("connect", () => {
    const rewrittenPath = stripBoothlehPrefix(req.url);
    const headerLines = Object.entries(req.headers)
      .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(", ") : value}`)
      .join("\r\n");
    upstream.write(`${req.method} ${rewrittenPath} HTTP/1.1\r\n${headerLines}\r\n\r\n`);
    if (head && head.length) upstream.write(head);
    upstream.pipe(socket);
    socket.pipe(upstream);
  });
}

app.prepare().then(() => {
  const server = createServer((req, res) => {
    if (isBoothlehPath(req.url)) {
      proxyHttpToBoothleh(req, res);
      return;
    }
    const parsedUrl = parse(req.url, true);
    handle(req, res, parsedUrl);
  });

  // Seul /boothleh/* utilise des connexions WebSocket dans ce projet (agent caméra local,
  // voir BoothLeh/claude/boothleh-architecture-agent-central.md) — en production (ce
  // fichier, pas `next dev`), aucun autre usage connu de WebSocket n'existe côté Next.js
  // lui-même, donc tout le reste est simplement refusé.
  server.on("upgrade", (req, socket, head) => {
    if (isBoothlehPath(req.url)) {
      proxyUpgradeToBoothleh(req, socket, head);
      return;
    }
    socket.destroy();
  });

  server.listen(port, () => {
    // eslint-disable-next-line no-console
    console.log(`> pixleh prêt sur http://${hostname}:${port} (env: ${process.env.NODE_ENV})`);
  });
});
