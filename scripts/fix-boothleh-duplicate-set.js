/**
 * Correctif ponctuel (audit sécurité Cloudflare 13/12/2026, "piste à vérifier" sur le
 * doublon de set BoothLeh) : pose une contrainte d'unicité en base pour empêcher qu'une
 * galerie se retrouve avec DEUX sets "BoothLeh" (Collection.isBoothlehSet = true) en cas
 * de création concurrente (ex. la borne qui rattache un événement pile au moment où le
 * dashboard crée le même projet).
 *
 * Ce script ne peut pas être lancé depuis la session Claude (le réseau de la machine
 * virtuelle qu'elle utilise pour agir sur cet ordinateur ne peut pas atteindre la base de
 * données) : à lancer soi-même, une fois, depuis un vrai terminal sur cette machine :
 *
 *   cd ProjetPix/pixistudio
 *   node scripts/fix-boothleh-duplicate-set.js
 *
 * Sans danger pour les données existantes : si un doublon existe déjà, le script
 * s'arrête et l'affiche au lieu de poser la contrainte (qui échouerait de toute façon
 * tant qu'un doublon existe). Peut être relancé sans risque (idempotent) une fois
 * la contrainte posée : il détecte qu'elle existe déjà et ne fait rien.
 */
require("dotenv").config();
const { Client } = require("pg");

async function main() {
  // DATABASE_URL utilise le paramètre Prisma "?schema=pixistudio", que pg (node-postgres)
  // ne comprend pas nativement : on force le search_path nous-mêmes pour viser le bon schéma.
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  await client.query('SET search_path TO pixistudio, public');
  try {
    const { rows: dupes } = await client.query(`
      SELECT "galleryId", COUNT(*) AS n
      FROM "Collection"
      WHERE "isBoothlehSet" = true
      GROUP BY "galleryId"
      HAVING COUNT(*) > 1
    `);

    if (dupes.length > 0) {
      console.error("Doublon(s) détecté(s) -- la contrainte n'a PAS été posée :");
      for (const d of dupes) {
        console.error(`  galleryId=${d.galleryid ?? d.galleryId}  (${d.n} sets BoothLeh)`);
      }
      console.error(
        "\nRésolvez d'abord ces doublons (garder un seul Collection avec " +
        "isBoothlehSet=true par galerie, par exemple en repassant les autres à false ou en " +
        "les supprimant si vides), puis relancez ce script."
      );
      process.exitCode = 1;
      return;
    }

    const { rows: existing } = await client.query(`
      SELECT 1 FROM pg_indexes
      WHERE indexname = 'Collection_galleryId_boothlehSet_unique'
    `);
    if (existing.length > 0) {
      console.log("La contrainte existe déjà -- rien à faire.");
      return;
    }

    await client.query(`
      CREATE UNIQUE INDEX "Collection_galleryId_boothlehSet_unique"
      ON "Collection" ("galleryId")
      WHERE "isBoothlehSet" = true
    `);
    console.log("OK : contrainte d'unicité posée avec succès sur Collection.");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Échec :", err.message);
  process.exitCode = 1;
});
