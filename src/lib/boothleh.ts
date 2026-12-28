import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { AccessError } from "@/lib/access";
import { assertGalleryQuota } from "@/lib/quotas";
import { slugify, randomSuffix } from "@/lib/slug";
import { isFeatureLive } from "@/lib/platformFeatures";

/**
 * Logique métier du module BoothLeh (borne de retrouvailles photo par reconnaissance
 * faciale — voir claude/cahier-des-charges-boothleh.md, sections 14/14.1/14.5), partagée
 * entre deux surfaces distinctes qui ne doivent PAS être confondues :
 *
 *  - L'API publique (`/api/public/galleries*`, authentifiée par clé API studio) : appelée
 *    serveur à serveur par le backend Python de la borne BoothLeh elle-même, sur place,
 *    pour LIER UN ÉVÉNEMENT (Gallery.externalRef) à une galerie. Ce fichier ne change pas
 *    son comportement, à une correction près (voir ensureBoothlehCollection ci-dessous).
 *  - Les nouvelles routes internes (`/api/boothleh/*`, authentifiées par session NextAuth)
 *    : appelées par le dashboard Pixleh lui-même, quand le studio crée/gère ses "projets
 *    BoothLeh" DEPUIS SON COMPTE — potentiellement avant même qu'un événement existe côté
 *    borne (cas "Galerie existante" de la maquette BoothLeh-Nouveau-Projet, 14.1/14.4).
 *
 * Un "projet BoothLeh" = une Gallery qui a un set (Collection) avec isBoothlehSet=true.
 * Gallery.externalRef (l'id de l'événement borne) est un attribut SÉPARÉ, posé seulement
 * quand la borne elle-même lie un événement à cette galerie — un projet peut donc exister
 * sans externalRef (créé depuis le dashboard, pas encore utilisé sur place), d'où deux
 * garde-fous anti-doublon différents selon qui pose la question :
 *   - la borne (API publique) ne doit pas lier un second événement à une galerie déjà liée
 *     à un premier événement -> garde-fou sur `externalRef`, inchangé.
 *   - le dashboard ne doit pas créer un second set BoothLeh sur une galerie qui en a déjà
 *     un -> garde-fou sur l'EXISTENCE d'un Collection.isBoothlehSet=true, nouveau ci-dessous.
 */

export class BoothlehProjectConflictError extends AccessError {
  constructor(message: string) {
    super(message, 409);
  }
}

/**
 * Vérifie que ce studio a réellement accès à BoothLeh (Plan.boothlehEnabled ET la
 * fonctionnalité plateforme "boothleh" activée dans /admin/features), et lève une
 * AccessError (403) sinon.
 *
 * Jusqu'ici (audit sécurité Cloudflare 13/12/2026, finding #7), seules les PAGES du
 * dashboard (/dashboard/boothleh*) faisaient cette vérification, pour afficher l'écran
 * d'upsell plutôt qu'une 403 brute — mais les routes API (/api/boothleh/*) elles-mêmes ne
 * vérifiaient rien, permettant à un studio sans l'option BoothLeh d'utiliser l'API
 * directement (devtools, script, etc.) en contournant simplement l'interface. Les pages
 * continuent d'afficher leur propre écran d'upsell (elles font encore leur propre vérification
 * AVANT d'appeler l'API, donc l'utilisateur normal ne voit jamais cette 403) ; cette fonction
 * ferme le contournement direct de l'API.
 */
export async function requireBoothlehAccess(studioId: string): Promise<void> {
  const [boothlehPlanRows, boothlehLive] = await Promise.all([
    // Plan.boothlehEnabled trop récent pour le Prisma Client généré du sandbox (même
    // limitation que isBoothlehSet ci-dessus) : lu via $queryRaw, comme dans les pages.
    prisma.$queryRaw<{ boothlehEnabled: boolean }[]>`
      SELECT p."boothlehEnabled" FROM "Studio" s JOIN "Plan" p ON p."id" = s."planId"
      WHERE s."id" = ${studioId}
    `,
    isFeatureLive("boothleh"),
  ]);
  const hasAccess = Boolean(boothlehPlanRows[0]?.boothlehEnabled) && boothlehLive;
  if (!hasAccess) {
    throw new AccessError("BoothLeh n'est pas inclus dans votre plan actuel.", 403);
  }
}

/**
 * Vérifie que `clientId` (fourni par le formulaire de création de projet, ou par le backend
 * BoothLeh lui-même via l'API publique) désigne bien un Client CRM DE CE STUDIO, et renvoie
 * son id si oui, null sinon (silencieusement — un id invalide/périmé ne doit pas faire
 * échouer la création de la galerie, juste ne pas lier de client).
 *
 * Audit sécurité Cloudflare 13/12/2026, piste à vérifier : sans ce contrôle, `clientId`
 * était écrit tel quel sur Gallery.clientId. Or /client (l'espace client) liste TOUTES les
 * galeries d'un Client CRM dont l'email correspond à la session en cours, quel que soit le
 * studio propriétaire (voir src/app/client/(app)/page.tsx — un même visiteur peut légitimement
 * être client de plusieurs studios). Un studio pouvait donc faire apparaître l'une de ses
 * propres galeries dans l'espace client d'une personne qui n'est PAS son client, simplement en
 * devinant/réutilisant l'id d'un Client appartenant à un autre studio.
 */
async function resolveOwnClientId(studioId: string, clientId: string | undefined | null): Promise<string | null> {
  if (!clientId) return null;
  const client = await prisma.client.findFirst({ where: { id: clientId, studioId }, select: { id: true } });
  return client?.id ?? null;
}

/** isBoothlehSet trop récent pour le Prisma Client généré du sandbox de développement (même
 * limitation que isSocialDefault, voir schema.prisma) : toujours lu/écrit en $queryRaw/
 * $executeRaw ici, qu'Adriel ait ou non déjà relancé `prisma generate` localement — ce
 * fichier doit rester correct dans les deux cas. */
async function findBoothlehCollectionId(galleryId: string): Promise<string | null> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Collection" WHERE "galleryId" = ${galleryId} AND "isBoothlehSet" = true LIMIT 1
  `;
  return rows[0]?.id ?? null;
}

/**
 * Vrai si CE set (Collection) précis est un set "BoothLeh" — utilisé par l'upload studio
 * classique (POST /api/galleries/[id]/photos) pour savoir si une photo uploadée via le
 * sélecteur de set normal (pas l'API publique de la borne) doit quand même déclencher
 * l'indexation immédiate côté BoothLeh (voir notifyBoothlehPhotoAdded, cahier des charges
 * 14.9) : c'est le cas "je shoote, je sauvegarde directement dans la galerie" d'Adriel, où
 * la photo n'arrive jamais par l'API publique de la borne.
 */
export async function isBoothlehCollection(collectionId: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Collection" WHERE "id" = ${collectionId} AND "isBoothlehSet" = true LIMIT 1
  `;
  return rows.length > 0;
}

/**
 * Garantit qu'un set "BoothLeh" existe sur cette galerie, EN PLUS des sets déjà présents
 * (jamais de modification des sets/photos déjà là) : le crée s'il n'existe pas encore,
 * réutilise celui qui existe déjà sinon (corrige un doublon possible côté API publique :
 * avant cette fonction, POST /api/public/galleries avec un `galleryId` manuel réinsérait
 * un set à chaque appel, sans vérifier qu'un projet n'avait pas déjà été créé pour cette
 * galerie depuis le dashboard Pixleh — voir docstring de fichier ci-dessus).
 */
async function ensureBoothlehCollection(galleryId: string, title: string): Promise<string> {
  const existing = await findBoothlehCollectionId(galleryId);
  if (existing) return existing;

  const lastPosition = await prisma.collection.findFirst({
    where: { galleryId },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  const id = randomUUID();
  await prisma.$executeRaw`INSERT INTO "Collection" ("id", "galleryId", "title", "position", "visibility", "isPortfolioDefault", "isSocialDefault", "isBoothlehSet")
    VALUES (${id}, ${galleryId}, ${title}, ${(lastPosition?.position ?? -1) + 1}, ARRAY['CLIENT']::"SetVisibility"[], false, false, true)`;
  return id;
}

// ---------------------------------------------------------------------------------------
// Utilisé par l'API publique (événement borne -> galerie)
// ---------------------------------------------------------------------------------------

/** Chemin "rattachement manuel" de POST /api/public/galleries (galleryId fourni). */
export async function linkEventToExistingGallery(
  studioId: string,
  input: { galleryId: string; externalRef: string; eventDate?: string }
) {
  const gallery = await prisma.gallery.findFirst({ where: { id: input.galleryId, studioId } });
  if (!gallery) throw new AccessError("Galerie introuvable", 404);

  if (gallery.externalRef) {
    if (gallery.externalRef === input.externalRef) {
      // Rappel idempotent (ex: retentative après coupure réseau) : rien à refaire.
      return { gallery, created: false };
    }
    throw new BoothlehProjectConflictError(
      "Cette galerie a déjà un set BoothLeh (liée à un autre événement)"
    );
  }

  const updated = await prisma.gallery.update({
    where: { id: gallery.id },
    data: {
      externalRef: input.externalRef,
      eventDate: input.eventDate ? new Date(input.eventDate) : gallery.eventDate,
    },
  });
  // Réutilise le set BoothLeh déjà créé depuis le dashboard s'il existe (cas "Galerie
  // existante" pré-créée en projet, voir docstring de fichier), sinon en crée un.
  await ensureBoothlehCollection(gallery.id, "BoothLeh");

  return { gallery: updated, created: true };
}

/** Chemin "création automatique" de POST /api/public/galleries (pas de galleryId). */
export async function createGalleryForEvent(
  studioId: string,
  input: { externalRef: string; title: string; eventDate?: string; clientId?: string; categoryTag?: string }
) {
  const existing = await prisma.gallery.findUnique({ where: { externalRef: input.externalRef } });
  if (existing) {
    if (existing.studioId !== studioId) {
      throw new AccessError("externalRef déjà utilisé par un autre studio", 409);
    }
    return { gallery: existing, created: false };
  }

  await assertGalleryQuota(studioId);

  let slug = slugify(input.title);
  if (await prisma.gallery.findUnique({ where: { slug } })) {
    slug = `${slug}-${randomSuffix(5)}`;
  }
  const guestSlug = `${slug}-${randomSuffix(8)}`;
  const ownClientId = await resolveOwnClientId(studioId, input.clientId);

  const gallery = await prisma.gallery.create({
    data: {
      studioId,
      title: input.title,
      slug,
      guestSlug,
      externalRef: input.externalRef,
      clientId: ownClientId,
      categoryTag: input.categoryTag || null,
      eventDate: input.eventDate ? new Date(input.eventDate) : null,
      status: "DRAFT",
      defaultVisibility: ["CLIENT"],
      collections: {
        create: [{ title: "Portfolio", position: 0, isPortfolioDefault: true, visibility: [] }],
      },
    },
  });

  await ensureBoothlehCollection(gallery.id, "BoothLeh");

  return { gallery, created: true };
}

/**
 * Recherche/liste les galeries du studio pour le sélecteur de la BORNE (GET /api/public/
 * galleries — appelé par le backend BoothLeh, pas par le dashboard). `hasBoothlehSet` y
 * signifie "déjà liée à un événement" (externalRef posé) : une galerie avec un projet
 * BoothLeh préparé depuis le dashboard mais SANS événement lié reste sélectionnable ici,
 * c'est justement le but (la borne viendra lier son événement dessus).
 */
export async function searchGalleriesForDevicePicker(studioId: string, q: string | undefined, limit: number) {
  const where = { studioId, ...(q ? { title: { contains: q, mode: "insensitive" as const } } : {}) };
  const [galleries, total] = await Promise.all([
    prisma.gallery.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      select: { id: true, title: true, slug: true, externalRef: true, createdAt: true, _count: { select: { photos: true } } },
    }),
    prisma.gallery.count({ where }),
  ]);
  return {
    total,
    galleries: galleries.map((g) => ({
      id: g.id,
      title: g.title,
      slug: g.slug,
      photoCount: g._count.photos,
      createdAt: g.createdAt,
      hasBoothlehSet: g.externalRef !== null,
    })),
  };
}

// ---------------------------------------------------------------------------------------
// Utilisé par le dashboard Pixleh (le studio gère ses "projets BoothLeh" depuis son compte)
// ---------------------------------------------------------------------------------------

/**
 * Recherche/liste les galeries du studio pour le sélecteur "Galerie existante" DEPUIS LE
 * DASHBOARD (BoothLeh-Nouveau-Projet, 14.1/14.4). Ici `hasBoothlehProject` signifie "a déjà
 * un set BoothLeh" (peu importe qu'un événement y soit lié ou non) : c'est le vrai critère
 * de doublon pour CETTE action (créer un projet = ajouter un set), distinct de celui utilisé
 * côté borne ci-dessus.
 */
export async function searchGalleriesForDashboardPicker(studioId: string, q: string | undefined, limit: number) {
  const where = { studioId, ...(q ? { title: { contains: q, mode: "insensitive" as const } } : {}) };
  const [galleries, total] = await Promise.all([
    prisma.gallery.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      select: { id: true, title: true, slug: true, createdAt: true, _count: { select: { photos: true } } },
    }),
    prisma.gallery.count({ where }),
  ]);
  const ids = galleries.map((g) => g.id);
  const boothlehRows = ids.length
    ? await prisma.$queryRaw<{ galleryId: string }[]>`
        SELECT "galleryId" FROM "Collection" WHERE "galleryId" = ANY(${ids}) AND "isBoothlehSet" = true
      `
    : [];
  const withProject = new Set(boothlehRows.map((r) => r.galleryId));

  return {
    total,
    galleries: galleries.map((g) => ({
      id: g.id,
      title: g.title,
      slug: g.slug,
      photoCount: g._count.photos,
      createdAt: g.createdAt,
      hasBoothlehProject: withProject.has(g.id),
    })),
  };
}

/**
 * Un seul projet BoothLeh par id de set (collectionId), pour la page de réglages
 * /dashboard/boothleh/[id] (cahier des charges BoothLeh 14.22) — cette page reste dans
 * l'écosystème Pixleh (sidebar/en-tête/fil d'Ariane) et embarque les réglages du projet
 * (cartes Envoi/Cadre/Retouche) dans un iframe pointant vers /boothleh/launch-operateur,
 * plutôt que de rediriger la fenêtre entière comme le faisait l'ancien bouton "Réglages
 * opérateur" (voir 14.19/14.21, remplacés par 14.22). `null` si le set n'existe pas, n'est
 * plus un set BoothLeh (projet archivé), ou n'appartient pas à ce studio.
 */
export async function getBoothlehProjectByCollectionId(studioId: string, collectionId: string) {
  const rows = await prisma.$queryRaw<
    { collectionId: string; projectName: string; galleryId: string; galleryTitle: string; gallerySlug: string; externalRef: string | null }[]
  >`
    SELECT
      c."id" AS "collectionId",
      c."title" AS "projectName",
      g."id" AS "galleryId",
      g."title" AS "galleryTitle",
      g."slug" AS "gallerySlug",
      g."externalRef" AS "externalRef"
    FROM "Collection" c
    JOIN "Gallery" g ON g."id" = c."galleryId"
    WHERE c."id" = ${collectionId} AND g."studioId" = ${studioId} AND c."isBoothlehSet" = true
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    collectionId: row.collectionId,
    projectName: row.projectName,
    galleryId: row.galleryId,
    galleryTitle: row.galleryTitle,
    gallerySlug: row.gallerySlug,
    hasEvent: row.externalRef !== null,
  };
}

/** Liste "Mes projets BoothLeh" (voir maquette BoothLeh-Projets, 14.1). */
export async function listBoothlehProjects(studioId: string) {
  const rows = await prisma.$queryRaw<
    { collectionId: string; projectName: string; galleryId: string; galleryTitle: string; gallerySlug: string; externalRef: string | null; createdAt: Date; photoCount: bigint }[]
  >`
    SELECT
      c."id" AS "collectionId",
      c."title" AS "projectName",
      g."id" AS "galleryId",
      g."title" AS "galleryTitle",
      g."slug" AS "gallerySlug",
      g."externalRef" AS "externalRef",
      g."createdAt" AS "createdAt",
      (SELECT COUNT(*) FROM "Photo" p WHERE p."collectionId" = c."id") AS "photoCount"
    FROM "Collection" c
    JOIN "Gallery" g ON g."id" = c."galleryId"
    WHERE g."studioId" = ${studioId} AND c."isBoothlehSet" = true
    ORDER BY g."createdAt" DESC
  `;

  return rows.map((r) => ({
    collectionId: r.collectionId,
    projectName: r.projectName,
    galleryId: r.galleryId,
    galleryTitle: r.galleryTitle,
    gallerySlug: r.gallerySlug,
    hasEvent: r.externalRef !== null,
    createdAt: r.createdAt,
    photoCount: Number(r.photoCount),
  }));
}

/**
 * Crée un "projet BoothLeh" depuis le dashboard : soit en l'ajoutant à une galerie déjà
 * existante du studio (`galleryId`), soit en créant une nouvelle galerie (`title`/`clientId`/
 * `categoryTag`, repris des vrais champs du formulaire "Nouvelle galerie" Pixleh). Ne touche
 * jamais `externalRef` : ce sera la borne elle-même, plus tard, qui liera un événement à
 * cette galerie via l'API publique (voir docstring de fichier).
 */
export async function createBoothlehProject(
  studioId: string,
  input: {
    galleryId?: string;
    title?: string;
    clientId?: string;
    categoryTag?: string;
    projectName?: string;
    /** Photo de couverture choisie dans la galerie (onglet "Galerie existante" seulement,
     * voir maquette BoothLeh-Nouveau-Projet, cahier des charges BoothLeh 14.10) — doit
     * appartenir à la galerie visée, vérifié ci-dessous avant d'écrire Gallery.coverPhotoId. */
    coverPhotoId?: string;
  }
) {
  const projectTitle = input.projectName?.trim() || "BoothLeh";

  if (input.galleryId) {
    const gallery = await prisma.gallery.findFirst({ where: { id: input.galleryId, studioId } });
    if (!gallery) throw new AccessError("Galerie introuvable", 404);

    // Correctif 28/12/2026 (bug constaté en vidéo par Adriel : plusieurs sets "BoothLeh"
    // créés sur UNE SEULE galerie). La vérification ci-dessous (findBoothlehCollectionId)
    // existait déjà mais souffrait d'une course (TOCTOU) : vérification puis insertion en
    // deux requêtes séparées, sans rien pour empêcher deux requêtes HTTP presque
    // simultanées (ex: double clic/double soumission, exactement ce que provoquait le bug
    // de rafraîchissement corrigé juste au-dessus dans ce commit) de passer la vérification
    // toutes les deux avant qu'aucune des deux insertions n'ait eu lieu. Un verrou
    // consultatif Postgres (pg_advisory_xact_lock), tenu pour la durée de la transaction et
    // dérivé de l'id de la galerie, sérialise ces requêtes concurrentes : la seconde attend
    // que la première ait fini (et vu son INSERT), donc revoit bien l'état à jour au moment
    // de sa propre vérification.
    const { collectionId, created } = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${gallery.id}))`;

      // Changement 28/12/2026 (demande explicite Adriel, suite au test vidéo) : on
      // autorise maintenant PLUSIEURS sessions BoothLeh successives sur une même galerie
      // (ex: "archiver" une session terminée puis en démarrer une autre plus tard) — la
      // règle n'est donc plus "cette galerie a déjà un set BoothLeh, point final", mais
      // "cette galerie a déjà une SECTION portant EXACTEMENT ce nom". On vérifie contre
      // TOUTES les sections de la galerie (pas seulement isBoothlehSet = true) : une section
      // archivée (voir archiveBoothlehProject — ne supprime rien, retire juste l'étiquette
      // BoothLeh) garde son titre et doit donc, elle aussi, bloquer un nom identique — sinon
      // on se retrouve avec deux sections "BoothLeh" visuellement indiscernables, exactement
      // ce qu'Adriel a signalé. Un nom différent passe toujours sans problème.
      const duplicateTitleId = await (async () => {
        const rows = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "Collection" WHERE "galleryId" = ${gallery.id} AND "title" = ${projectTitle} LIMIT 1
        `;
        return rows[0]?.id ?? null;
      })();
      if (duplicateTitleId) {
        throw new BoothlehProjectConflictError("Un projet BoothLeh avec ce nom existe déjà dans cette galerie — choisissez un nom différent");
      }

      const lastPosition = await tx.collection.findFirst({
        where: { galleryId: gallery.id },
        orderBy: { position: "desc" },
        select: { position: true },
      });
      const newCollectionId = randomUUID();
      await tx.$executeRaw`INSERT INTO "Collection" ("id", "galleryId", "title", "position", "visibility", "isPortfolioDefault", "isSocialDefault", "isBoothlehSet")
        VALUES (${newCollectionId}, ${gallery.id}, ${projectTitle}, ${(lastPosition?.position ?? -1) + 1}, ARRAY['CLIENT']::"SetVisibility"[], false, false, true)`;

      return { collectionId: newCollectionId, created: true };
    });

    if (input.coverPhotoId) {
      // Vérifie l'appartenance avant d'écrire : coverPhotoId vient du formulaire, jamais
      // fait confiance tel quel (voir maquette BoothLeh-Nouveau-Projet, 14.10).
      const photo = await prisma.photo.findFirst({
        where: { id: input.coverPhotoId, galleryId: gallery.id },
        select: { id: true },
      });
      if (photo) {
        await prisma.gallery.update({ where: { id: gallery.id }, data: { coverPhotoId: photo.id } });
      }
    }

    return { galleryId: gallery.id, collectionId, created };
  }

  // --- Nouvelle galerie ---------------------------------------------------------------
  const title = input.title?.trim();
  if (!title) throw new AccessError("Le titre de la galerie est requis", 400);

  // Demande Adriel (28/12/2026) : éviter de créer deux galeries BoothLeh avec EXACTEMENT
  // le même titre dans ce studio (typiquement : double soumission du formulaire, par ex.
  // parce que la liste ne s'était pas rafraîchie après la première création — voir le
  // correctif router.refresh() dans NewBoothlehProjectForm). Un titre différent passe sans
  // problème ; ceci ne touche QUE la création BoothLeh — la création de galerie "normale"
  // (hors BoothLeh) autorise toujours des titres en double, comportement existant conservé.
  const duplicateTitle = await prisma.gallery.findFirst({
    where: { studioId, title },
    select: { id: true },
  });
  if (duplicateTitle) {
    throw new BoothlehProjectConflictError("Une galerie avec ce nom existe déjà");
  }

  await assertGalleryQuota(studioId);

  let slug = slugify(title);
  if (await prisma.gallery.findUnique({ where: { slug } })) {
    slug = `${slug}-${randomSuffix(5)}`;
  }
  const guestSlug = `${slug}-${randomSuffix(8)}`;
  const ownClientId = await resolveOwnClientId(studioId, input.clientId);

  const gallery = await prisma.gallery.create({
    data: {
      studioId,
      title,
      slug,
      guestSlug,
      clientId: ownClientId,
      categoryTag: input.categoryTag || null,
      status: "DRAFT",
      defaultVisibility: ["CLIENT"],
      collections: {
        create: [{ title: "Portfolio", position: 0, isPortfolioDefault: true, visibility: [] }],
      },
    },
  });

  const collectionId = await ensureBoothlehCollection(gallery.id, projectTitle);

  return { galleryId: gallery.id, collectionId, created: true };
}

/** "Modifier" un projet (maquette BoothLeh-Projets, 14.1) : renomme le set BoothLeh. */
export async function renameBoothlehProject(studioId: string, collectionId: string, newTitle: string) {
  const title = newTitle.trim();
  if (!title) throw new AccessError("Le nom du projet est requis", 400);

  const owned = await prisma.$queryRaw<{ id: string }[]>`
    SELECT c."id" FROM "Collection" c
    JOIN "Gallery" g ON g."id" = c."galleryId"
    WHERE c."id" = ${collectionId} AND g."studioId" = ${studioId} AND c."isBoothlehSet" = true
  `;
  if (owned.length === 0) throw new AccessError("Projet BoothLeh introuvable", 404);

  await prisma.collection.update({ where: { id: collectionId }, data: { title } });
}

/**
 * "Archiver" un projet (maquette BoothLeh-Projets, 14.1) : retire l'étiquette BoothLeh du
 * set SANS rien supprimer — ni la galerie, ni le set lui-même (qui redevient un set normal),
 * ni les photos déjà livrées. Si un événement était lié (externalRef), il reste posé sur la
 * galerie à titre d'historique ; un futur upload de cette borne continuera d'arriver sans
 * erreur (voir POST /api/public/galleries/[id]/photos, qui gère déjà l'absence de set
 * BoothLeh en rangeant la photo hors set plutôt que d'échouer).
 */
export async function archiveBoothlehProject(studioId: string, collectionId: string) {
  const owned = await prisma.$queryRaw<{ id: string }[]>`
    SELECT c."id" FROM "Collection" c
    JOIN "Gallery" g ON g."id" = c."galleryId"
    WHERE c."id" = ${collectionId} AND g."studioId" = ${studioId} AND c."isBoothlehSet" = true
  `;
  if (owned.length === 0) throw new AccessError("Projet BoothLeh introuvable", 404);

  await prisma.$executeRaw`UPDATE "Collection" SET "isBoothlehSet" = false WHERE "id" = ${collectionId}`;
}
