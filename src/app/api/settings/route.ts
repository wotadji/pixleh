import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { requireStudioSession, AccessError } from "@/lib/access";
import { parseBookingHours, type BookingHours } from "@/lib/bookingHours";
import {
  normalizeStudioSiteConfig,
  setSectionData,
  reorderStudioSections,
  applyTemplate,
  STUDIO_TEMPLATE_IDS,
  STUDIO_LAYOUT_VARIANTS,
  STUDIO_ABOUT_LAYOUTS,
  type StudioSectionKey,
  type StudioTemplateId,
} from "@/lib/studioSitePage";

export async function GET() {
  try {
    const session = await requireStudioSession();
    const studio = await prisma.studio.findUnique({
      where: { id: session.user.studioId },
      include: { settings: true, pages: { where: { slug: "", type: "HOME" } } },
    });

    // Champs de facturation (legalForm/siret/vatNumber/vatExempt/iban/bic/
    // invoiceLegalMentions/invoiceNumberPrefix, 31/07/2026, demande d'Adriel : Réglages >
    // Facturation) n'existent pas encore dans le Prisma Client généré du sandbox (voir
    // commentaire sur StudioSettings dans schema.prisma) — lus à part via $queryRaw et
    // fusionnés dans studio.settings, même workaround que les autres champs récents.
    let studioWithBilling = studio;
    if (studio?.settings) {
      const [billingRow] = await prisma.$queryRaw<
        {
          legalForm: string | null;
          siret: string | null;
          vatNumber: string | null;
          vatExempt: boolean;
          vatRate: number | null;
          iban: string | null;
          bic: string | null;
          bankName: string | null;
          invoiceLegalMentions: string | null;
          invoiceNumberPrefix: string | null;
          bookingHours: unknown;
        }[]
      >`
        SELECT "legalForm", siret, "vatNumber", "vatExempt", "vatRate", iban, bic, "bankName", "invoiceLegalMentions", "invoiceNumberPrefix", "bookingHours"
        FROM "StudioSettings" WHERE "studioId" = ${session.user.studioId}
      `;
      studioWithBilling = {
        ...studio,
        settings: {
          ...studio.settings,
          legalForm: billingRow?.legalForm ?? null,
          siret: billingRow?.siret ?? null,
          vatNumber: billingRow?.vatNumber ?? null,
          vatExempt: billingRow?.vatExempt ?? true,
          vatRate: billingRow?.vatRate ?? 20,
          iban: billingRow?.iban ?? null,
          bic: billingRow?.bic ?? null,
          bankName: billingRow?.bankName ?? null,
          invoiceLegalMentions: billingRow?.invoiceLegalMentions ?? null,
          invoiceNumberPrefix: billingRow?.invoiceNumberPrefix ?? null,
          // Toujours un planning complet et valide (voir parseBookingHours) — que le studio
          // n'ait encore rien configuré (colonne null) ou une valeur partiellement corrompue.
          bookingHours: parseBookingHours(billingRow?.bookingHours ?? null),
        },
      } as unknown as typeof studio;
    }

    // session.user.name/email sont relus depuis la base à chaque session (voir auth.ts) :
    // pas besoin d'une requête séparée, ils sont déjà à jour.
    // Disposition + template de la page d'accueil du site vitrine (voir
    // src/lib/studioSitePage.ts) — toujours renvoyés sous forme normalisée (4 sections
    // connues + templateId valide), quelle que soit la forme déjà stockée en base (ancien
    // format figé, Phase 1 sans template, ou format actuel), pour que le dashboard n'ait
    // jamais à connaître ces anciens formats.
    const siteConfig = normalizeStudioSiteConfig(studio?.pages?.[0]?.sections);

    return NextResponse.json({
      studio: studioWithBilling,
      siteSections: siteConfig.sections,
      siteTemplateId: siteConfig.templateId,
      user: { name: session.user.name, email: session.user.email },
    });
  } catch (e) {
    return handleError(e);
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await requireStudioSession();
    const body = await req.json();

    const studio = await prisma.studio.update({
      where: { id: session.user.studioId },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.brandColor !== undefined && { brandColor: body.brandColor }),
      },
    });

    // Bug corrigé : la branche `create` de cet upsert ne reprenait pas les valeurs reçues
    // dans `body` — si aucune ligne StudioSettings n'existait encore pour ce studio (premier
    // enregistrement), le texte/activation du filigrane tapés par l'utilisateur étaient
    // silencieusement ignorés (une ligne vide était créée avec les valeurs par défaut du
    // schéma). `update` et `create` doivent porter les mêmes champs.
    const settingsData = {
      ...(body.aboutTitle !== undefined && { aboutTitle: body.aboutTitle }),
      ...(body.aboutBody !== undefined && { aboutBody: body.aboutBody }),
      ...(body.contactEmail !== undefined && { contactEmail: body.contactEmail }),
      ...(body.contactPhone !== undefined && { contactPhone: body.contactPhone }),
      ...(body.address !== undefined && { address: body.address }),
      ...(body.instagramUrl !== undefined && { instagramUrl: body.instagramUrl }),
      ...(body.facebookUrl !== undefined && { facebookUrl: body.facebookUrl }),
      ...(body.watermarkText !== undefined && { watermarkText: body.watermarkText }),
      ...(body.watermarkEnabled !== undefined && { watermarkEnabled: body.watermarkEnabled }),
      ...(body.carouselSlides !== undefined && { carouselSlides: body.carouselSlides }),
    };
    const settings = await prisma.studioSettings.upsert({
      where: { studioId: session.user.studioId },
      update: settingsData,
      create: { studioId: session.user.studioId, ...settingsData },
    });

    // Champs de facturation (31/07/2026, Réglages > Facturation) n'existent pas encore dans le
    // Prisma Client généré du sandbox (voir commentaire sur StudioSettings dans schema.prisma)
    // — écrits à part via $executeRaw après l'upsert ci-dessus (qui garantit que la ligne
    // StudioSettings existe déjà, même si c'est le tout premier enregistrement), même
    // workaround que les autres champs récents (studioSignatureDataUrl, place...).
    if (body.legalForm !== undefined) {
      await prisma.$executeRaw`UPDATE "StudioSettings" SET "legalForm" = ${body.legalForm} WHERE "studioId" = ${session.user.studioId}`;
    }
    if (body.siret !== undefined) {
      await prisma.$executeRaw`UPDATE "StudioSettings" SET siret = ${body.siret} WHERE "studioId" = ${session.user.studioId}`;
    }
    if (body.vatNumber !== undefined) {
      await prisma.$executeRaw`UPDATE "StudioSettings" SET "vatNumber" = ${body.vatNumber} WHERE "studioId" = ${session.user.studioId}`;
    }
    if (body.vatExempt !== undefined) {
      await prisma.$executeRaw`UPDATE "StudioSettings" SET "vatExempt" = ${Boolean(body.vatExempt)} WHERE "studioId" = ${session.user.studioId}`;
    }
    if (body.vatRate !== undefined) {
      const vatRate = body.vatRate === null || body.vatRate === "" ? null : Number(body.vatRate);
      await prisma.$executeRaw`UPDATE "StudioSettings" SET "vatRate" = ${vatRate} WHERE "studioId" = ${session.user.studioId}`;
    }
    if (body.iban !== undefined) {
      await prisma.$executeRaw`UPDATE "StudioSettings" SET iban = ${body.iban} WHERE "studioId" = ${session.user.studioId}`;
    }
    if (body.bic !== undefined) {
      await prisma.$executeRaw`UPDATE "StudioSettings" SET bic = ${body.bic} WHERE "studioId" = ${session.user.studioId}`;
    }
    if (body.bankName !== undefined) {
      await prisma.$executeRaw`UPDATE "StudioSettings" SET "bankName" = ${body.bankName} WHERE "studioId" = ${session.user.studioId}`;
    }
    if (body.invoiceLegalMentions !== undefined) {
      await prisma.$executeRaw`UPDATE "StudioSettings" SET "invoiceLegalMentions" = ${body.invoiceLegalMentions} WHERE "studioId" = ${session.user.studioId}`;
    }
    if (body.invoiceNumberPrefix !== undefined) {
      await prisma.$executeRaw`UPDATE "StudioSettings" SET "invoiceNumberPrefix" = ${body.invoiceNumberPrefix} WHERE "studioId" = ${session.user.studioId}`;
    }
    // Horaires d'ouverture des réservations (Réglages > Réservations, 11/08/2026) — normalisés
    // via parseBookingHours avant écriture : un jour manquant/invalide dans ce que le
    // formulaire envoie retombe sur le défaut de ce jour plutôt que de corrompre la colonne ou
    // de faire échouer toute la sauvegarde pour un seul champ mal formé.
    if (body.bookingHours !== undefined) {
      const normalized: BookingHours = parseBookingHours(body.bookingHours);
      await prisma.$executeRaw`UPDATE "StudioSettings" SET "bookingHours" = ${JSON.stringify(normalized)}::jsonb WHERE "studioId" = ${session.user.studioId}`;
    }

    // Contenu et disposition de la page d'accueil du site vitrine (hero, aperçu portfolio,
    // à propos, appel à l'action) — voir src/lib/studioSitePage.ts. Les 3 groupes de champs
    // ci-dessous (texte du hero, texte du CTA, réordonnancement) partagent la même ligne
    // `Page` et doivent donc se FUSIONNER plutôt que s'écraser : on charge la ligne une seule
    // fois, on applique chaque changement présent dans `body` par-dessus, puis on enregistre.
    const touchesSiteSections =
      body.heroTitle !== undefined ||
      body.heroSubtitle !== undefined ||
      body.ctaTitle !== undefined ||
      body.ctaSubtitle !== undefined ||
      body.ctaButtonLabel !== undefined ||
      body.siteSections !== undefined ||
      body.siteTemplateId !== undefined ||
      body.heroLayout !== undefined ||
      body.portfolioLayout !== undefined ||
      body.aboutLayout !== undefined;
    if (touchesSiteSections) {
      const existing = await prisma.page.findUnique({
        where: { studioId_slug: { studioId: session.user.studioId, slug: "" } },
      });
      let config = normalizeStudioSiteConfig(existing?.sections);
      // Choisir un template applique son préréglage ordre/activation (le contenu déjà
      // saisi dans chaque section, lui, ne bouge pas — voir applyTemplate) ; fait AVANT le
      // reste pour qu'un réordonnancement manuel envoyé dans la même requête (pas le cas
      // aujourd'hui côté dashboard, mais plus sûr) reste prioritaire.
      if (typeof body.siteTemplateId === "string" && (STUDIO_TEMPLATE_IDS as string[]).includes(body.siteTemplateId)) {
        config = applyTemplate(config, body.siteTemplateId as StudioTemplateId);
      }
      let sections = config.sections;
      if (body.heroTitle !== undefined || body.heroSubtitle !== undefined) {
        const data: Record<string, string> = {};
        if (body.heroTitle !== undefined) data.title = String(body.heroTitle);
        if (body.heroSubtitle !== undefined) data.subtitle = String(body.heroSubtitle);
        sections = setSectionData(sections, "hero", data);
      }
      if (body.ctaTitle !== undefined || body.ctaSubtitle !== undefined || body.ctaButtonLabel !== undefined) {
        const data: Record<string, string> = {};
        if (body.ctaTitle !== undefined) data.title = String(body.ctaTitle);
        if (body.ctaSubtitle !== undefined) data.subtitle = String(body.ctaSubtitle);
        if (body.ctaButtonLabel !== undefined) data.buttonLabel = String(body.ctaButtonLabel);
        sections = setSectionData(sections, "contactCta", data);
      }
      // Style indépendant par bloc (31/12/2026, retour d'Adriel : "je veux choisir
      // moi-même le type de carrousel, le type d'à propos...") — surcharge le préréglage du
      // template pour CE bloc seulement, voir resolveHeroStyle/resolvePortfolioStyle/
      // resolveAboutLayout dans studioSitePage.ts. Une valeur absente/invalide est ignorée
      // (on ne sait pas écrire une chaîne vide "pour revenir au template" autrement : le
      // studio choisit alors de nouveau le template pour réinitialiser).
      if (typeof body.heroLayout === "string" && (STUDIO_LAYOUT_VARIANTS as string[]).includes(body.heroLayout)) {
        sections = setSectionData(sections, "hero", { layout: body.heroLayout });
      }
      if (
        typeof body.portfolioLayout === "string" &&
        (STUDIO_LAYOUT_VARIANTS as string[]).includes(body.portfolioLayout)
      ) {
        sections = setSectionData(sections, "portfolioPreview", { layout: body.portfolioLayout });
      }
      if (typeof body.aboutLayout === "string" && (STUDIO_ABOUT_LAYOUTS as string[]).includes(body.aboutLayout)) {
        sections = setSectionData(sections, "about", { layout: body.aboutLayout });
      }
      if (Array.isArray(body.siteSections)) {
        const order = body.siteSections
          .filter((s: unknown): s is { key: StudioSectionKey; enabled?: boolean } => !!s && typeof s === "object")
          .map((s: { key: StudioSectionKey; enabled?: boolean }) => ({ key: s.key, enabled: s.enabled !== false }));
        sections = reorderStudioSections(sections, order);
      }
      // Prisma type `Json` comme un objet indexable par defaut ; { templateId, sections }
      // est une valeur JSON valide mais pas une `InputJsonObject` typée, d'ou ce cast.
      const sectionsJson = { templateId: config.templateId, sections } as unknown as Prisma.InputJsonValue;
      if (existing) {
        await prisma.page.update({ where: { id: existing.id }, data: { sections: sectionsJson } });
      } else {
        await prisma.page.create({
          data: { studioId: session.user.studioId, type: "HOME", slug: "", title: "Accueil", sections: sectionsJson },
        });
      }
    }

    // Nom / email du COMPTE connecté (User) — distinct du nom du STUDIO (body.name,
    // géré plus haut) : le studio est l'entité affichée aux clients, l'utilisateur est
    // la personne qui se connecte au dashboard (utile notamment en équipe, où plusieurs
    // User peuvent partager un même Studio).
    let user: { name: string; email: string } | null = null;
    if (body.userName !== undefined || body.userEmail !== undefined) {
      const userData: { name?: string; email?: string } = {};
      if (body.userName !== undefined) {
        const name = String(body.userName).trim();
        if (!name) throw new AccessError("Le nom ne peut pas être vide.", 400);
        userData.name = name;
      }
      if (body.userEmail !== undefined) {
        const email = String(body.userEmail).toLowerCase().trim();
        if (!email) throw new AccessError("L'email ne peut pas être vide.", 400);
        if (email !== session.user.email) {
          const existing = await prisma.user.findUnique({ where: { email } });
          if (existing) throw new AccessError("Cet email est déjà utilisé par un autre compte.", 409);
        }
        userData.email = email;
      }
      user = await prisma.user.update({
        where: { id: session.user.id },
        data: userData,
        select: { name: true, email: true },
      });
    }

    return NextResponse.json({ studio, settings, user });
  } catch (e) {
    return handleError(e);
  }
}

function handleError(e: unknown) {
  if (e instanceof AccessError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error(e);
  return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
}
