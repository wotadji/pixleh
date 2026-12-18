// En-têtes de sécurité HTTP appliqués à toutes les réponses — voir l'audit du 20/07/2026
// (Sprint 1). CSP volontairement permissive sur script-src/style-src ('unsafe-inline'
// 'unsafe-eval') car Next.js et Tailwind en dépendent en l'état actuel du projet ; le
// verrouillage complet (nonces, suppression d'unsafe-eval) est un chantier ultérieur qui
// demande de tester chaque page manuellement pour ne rien casser. Le reste (frame-ancestors,
// object-src, base-uri, form-action) protège déjà contre le clickjacking et l'injection de
// balises <object>/<base> sans aucun risque de régression fonctionnelle.
const CSP = [
  "default-src 'self'",
  // "blob:" est indispensable : les modales de recadrage (logo, carrousel, blocs marketing
  // — LogoCropModal/BannerCropModal/ImageCropModal) prévisualisent le fichier choisi via
  // URL.createObjectURL(), qui génère une URL blob:. Sans cette entrée, le CSP bloque
  // silencieusement le chargement de l'aperçu (l'<img> déclenche onError, sans erreur JS
  // visible en dehors de la console) — régression trouvée le 21/07/2026.
  "img-src 'self' data: blob: https:",
  "media-src 'self' https:",
  // "'self'" ajouté le 11 décembre 2026 (cahier des charges BoothLeh 14.22) : la page
  // /dashboard/boothleh/[id] embarque les réglages opérateur BoothLeh (Envoi/Cadre/Retouche)
  // dans un iframe pointant vers /boothleh/launch-operateur (même origine, proxifié vers le
  // backend BoothLeh par le rewrite ci-dessous) -- sans "'self'" ici, le CSP bloquait cet
  // iframe silencieusement (frame-src explicite = liste blanche stricte, pas de "'self'"
  // implicite), même en même origine.
  "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  // api-adresse.data.gouv.fr : autocomplétion d'adresse (Base Adresse Nationale, voir
  // PrintSelectionPageView.tsx) appelée directement depuis le navigateur — sans cette entrée,
  // le CSP bloque silencieusement le fetch() (aucune erreur visible hors console), ce qui
  // rendait l'autocomplétion inopérante malgré un code correct (bug remonté par Adriel le
  // 01/08/2026 : "l'autocompletion ne fonctionne pas").
  // *.ingest.*.sentry.io : envoi des erreurs/traces côté navigateur vers Sentry (voir
  // sentry.client.config.ts) — même piège que ci-dessus si oublié : le SDK échouerait à
  // envoyer silencieusement, sans erreur visible hors console. Les 3 domaines couvrent les
  // régions d'hébergement Sentry (par défaut US/EU) ; sans DSN configuré, ce trafic n'existe
  // simplement jamais.
  "connect-src 'self' https://api.stripe.com https://api-adresse.data.gouv.fr https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Content-Security-Policy", value: CSP },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return [{ source: "/(.*)", headers: SECURITY_HEADERS }];
  },
  // Le proxy vers le backend BoothLeh (/boothleh/*) : EN PRODUCTION, géré à la main dans
  // server.js (HTTP + WebSocket, socket Unix — voir ce fichier et
  // BoothLeh/claude/boothleh-architecture-agent-central.md). Mais `npm run dev` lance
  // `next dev` directement, qui n'exécute PAS server.js du tout — sans un rewrite ici,
  // /boothleh/* renvoyait un 404 en développement local (régression trouvée le 18/12/2026
  // en testant la borne en local). Ce rewrite ne couvre donc QUE le développement local
  // (uniquement du HTTP classique vers BOOTHLEH_BACKEND_URL, pas de WebSocket ni de socket
  // Unix — suffisant en local où BoothLeh tourne simplement sur le port 8000) ; en
  // production NODE_ENV=production, donc ce bloc ne s'active jamais et server.js reste
  // seul responsable.
  async rewrites() {
    if (process.env.NODE_ENV === "production") return [];
    const boothlehBackendUrl = process.env.BOOTHLEH_BACKEND_URL || "http://localhost:8000";
    return [
      {
        source: "/boothleh/:path*",
        destination: `${boothlehBackendUrl}/:path*`,
      },
    ];
  },
  // Le stockage se fait sur un serveur de fichiers distant (SFTP), servi via
  // l'API interne /api/files/[...path], donc pas besoin de domaines d'images externes
  // sauf si vous exposez le serveur de fichiers directement en HTTP (voir README).
  //
  // remotePatterns vide (13/12/2026, audit sécurité Cloudflare finding #8) : hostname: "**"
  // autorisait l'optimiseur d'images Next.js (/_next/image?url=...) à aller chercher
  // N'IMPORTE QUELLE URL HTTPS, alors qu'aucun composant de ce projet n'utilise next/image
  // avec une source externe (confirmé : aucun import de "next/image" dans src/) — un vecteur
  // de SSRF/reconnaissance gratuit, sans aucun bénéfice fonctionnel. Si un jour une source
  // d'image externe légitime est ajoutée, déclarez ICI son hostname précis, jamais "**".
  images: {
    remotePatterns: [],
  },
  eslint: {
    ignoreDuringBuilds: false,
  },
  // Nécessaire pour que `sharp` et `ssh2-sftp-client` fonctionnent correctement
  // en tant que dépendances serveur uniquement (non bundlées côté client).
  // Sur Next.js 15+, cette option devient `serverExternalPackages` (top-level) :
  // si vous mettez à jour Next.js, déplacez simplement ce tableau à la racine.
  experimental: {
    serverComponentsExternalPackages: ["sharp", "ssh2-sftp-client"],
    // Obligatoire sur Next.js 14 pour que src/instrumentation.ts (chargement de Sentry au
    // démarrage du serveur) soit pris en compte — devient stable sans ce flag à partir de
    // Next.js 15, à retirer lors d'une future mise à jour.
    instrumentationHook: true,
  },
};

// withSentryConfig ajoute le plugin webpack Sentry (instrumentation automatique des routes API
// et Server Components, upload des source maps) — voir sentry.{client,server,edge}.config.ts
// et src/instrumentation.ts pour l'initialisation du SDK lui-même. On ne l'active QUE si
// Adriel a renseigné SENTRY_ORG/SENTRY_PROJECT (après création d'un compte sur sentry.io,
// voir README section 11) : sans ça, le plugin tenterait de s'authentifier auprès de l'API
// Sentry à chaque build et risquerait de faire échouer `next build` pour rien — le SDK
// continue de fonctionner normalement (capture d'erreurs) même sans upload de source maps.
const { withSentryConfig } = require("@sentry/nextjs");

module.exports =
  process.env.SENTRY_ORG && process.env.SENTRY_PROJECT
    ? withSentryConfig(nextConfig, {
        org: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        authToken: process.env.SENTRY_AUTH_TOKEN,
        // N'affiche les logs d'upload que dans la CI, pour ne pas polluer les builds locaux.
        silent: !process.env.CI,
        // Le projet n'a pas de Server Actions Sentry-instrumentées manuellement pour l'instant
        // ; laisser l'auto-instrumentation par défaut du plugin (routes API + Server Components).
        widenClientFileUpload: true,
      })
    : nextConfig;
