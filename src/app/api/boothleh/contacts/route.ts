import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStudioSession, handleApiError } from "@/lib/access";

/**
 * Liste des contacts BoothLeh (BoothlehContact) de toutes les galeries du studio connecté —
 * demande Adriel 29/12/2026 : bouton "voir les emails de BoothLeh" sur la page Invités
 * (onglet "BoothLeh", voir src/app/(studio)/dashboard/guests/page.tsx), équivalent BoothLeh
 * de GET /api/guests (GalleryGuest) juste à côté.
 *
 * $queryRaw plutôt que l'API Prisma typée : modèle trop récent pour le Prisma Client généré
 * du sandbox (même limitation que GalleryPreset, voir schema.prisma) — Adriel doit lancer
 * `prisma generate && prisma db push` localement avant que cette table soit utilisable en
 * production.
 */
export async function GET() {
  try {
    const session = await requireStudioSession();
    const rows = await prisma.$queryRaw<
      { id: string; email: string; phone: string | null; eventName: string; createdAt: Date;
        galleryId: string; galleryTitle: string; gallerySlug: string }[]
    >`
      SELECT c."id", c."email", c."phone", c."eventName", c."createdAt",
             g."id" AS "galleryId", g."title" AS "galleryTitle", g."slug" AS "gallerySlug"
      FROM "BoothlehContact" c
      JOIN "Gallery" g ON g."id" = c."galleryId"
      WHERE g."studioId" = ${session.user.studioId}
      ORDER BY c."createdAt" DESC
    `;

    return NextResponse.json({
      contacts: rows.map((c) => ({
        id: c.id,
        email: c.email,
        phone: c.phone,
        eventName: c.eventName,
        createdAt: c.createdAt,
        galleryId: c.galleryId,
        galleryTitle: c.galleryTitle,
        gallerySlug: c.gallerySlug,
      })),
    });
  } catch (e) {
    return handleApiError(e);
  }
}
