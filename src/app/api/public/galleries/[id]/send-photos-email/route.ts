import { NextResponse } from "next/server";
import { File } from "node:buffer";
import { prisma } from "@/lib/prisma";
import { requireApiKey } from "@/lib/apiKeyAuth";
import { AccessError, handleApiError } from "@/lib/access";
import { sendMail } from "@/lib/mailer";
import { buildEmailSignature } from "@/lib/emailSignature";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Envoi de l'e-mail de livraison des photos à un invité BoothLeh (voir cahier des charges
 * BoothLeh, section 14.12 et 14.16) — remplace l'envoi direct par le compte Resend mutualisé
 * BoothLeh (`backend/resend_sender.py`) : c'est désormais Pixleh qui envoie l'e-mail, via le
 * même `sendMail()` que tous les autres emails transactionnels de la plateforme (bienvenue,
 * galerie prête, facture...), avec la signature du studio (logo, nom, contact, lien du site —
 * voir `buildEmailSignature`) ajoutée en pied de message.
 *
 * Nuance par rapport à la décision du 10/12 (14.12) : il n'existe aujourd'hui aucune
 * messagerie SMTP PROPRE à chaque studio dans ce code (voir `src/lib/mailer.ts` — un seul
 * SMTP_* plateforme, partagé par tous les studios) ; « réutiliser la messagerie du studio »
 * se traduit donc concrètement par « réutiliser le transport plateforme + la signature/
 * branding du studio », pas un vrai compte SMTP par studio — même mécanisme que pour
 * sendGalleryReadyEmail. Documenté explicitement ici pour éviter toute confusion future.
 *
 * Le sujet/texte/HTML du message (objet + corps, avec variables déjà substituées) sont
 * entièrement composés côté BoothLeh (voir `backend/main.py`, réglages par projet ajoutés en
 * 14.12/14.16) — cette route ne fait que transporter l'e-mail et y ajouter la signature,
 * exactement comme pour les autres emails de la plateforme.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const { studioId } = await requireApiKey(req);
    const gallery = await prisma.gallery.findFirst({ where: { id: params.id, studioId } });
    if (!gallery) throw new AccessError("Galerie introuvable", 404);

    const studio = await prisma.studio.findUnique({
      where: { id: studioId },
      include: { settings: true },
    });
    if (!studio) throw new AccessError("Studio introuvable", 404);

    const formData = await req.formData();
    const to = (formData.get("to") as string | null)?.trim();
    const subject = (formData.get("subject") as string | null)?.trim();
    const text = (formData.get("text") as string | null) ?? "";
    const html = (formData.get("html") as string | null) ?? null;

    if (!to || !subject) {
      return NextResponse.json({ error: "Champs 'to' et 'subject' requis" }, { status: 400 });
    }

    const attachments: { filename: string; content: Buffer; contentType?: string }[] = [];
    for (const [key, value] of formData.entries()) {
      if (key === "photo" && value instanceof File) {
        attachments.push({
          filename: value.name || "photo.jpg",
          content: Buffer.from(await value.arrayBuffer()),
          contentType: value.type || "image/jpeg",
        });
      }
    }

    const signature = buildEmailSignature(
      { name: studio.name, slug: studio.slug, logoUrl: studio.logoUrl, brandColor: studio.brandColor },
      studio.settings
        ? { contactEmail: studio.settings.contactEmail, contactPhone: studio.settings.contactPhone }
        : null
    );

    const bodyHtml = html
      ? `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#374151;line-height:1.6;max-width:520px;">${html}</div>`
      : null;

    const result = await sendMail({
      to,
      subject,
      text: [text, signature.text].filter(Boolean).join("\n\n"),
      html: bodyHtml ? `${bodyHtml}${signature.html}` : undefined,
      attachments,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error || "Échec de l'envoi de l'email." }, { status: 502 });
    }
    return NextResponse.json({ sent: true });
  } catch (e) {
    return handleApiError(e);
  }
}
