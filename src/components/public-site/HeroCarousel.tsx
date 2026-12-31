"use client";

import { useEffect, useState } from "react";
import type { StudioLayoutVariant } from "@/lib/studioSitePage";

export interface HeroCarouselSlide {
  id: string;
  text: string;
  imageUrl: string | null;
}

/**
 * Bandeau carrousel affiché tout en haut de la page d'accueil publique du studio, juste
 * après le header (voir Réglages > Carrousel côté dashboard pour la config : texte +
 * image de fond par slide). Défilement automatique quand il y a plusieurs slides, avec
 * indicateurs cliquables ; ne s'affiche pas du tout si aucune slide n'est configurée.
 *
 * `variant` (30/12/2026, retour d'Adriel : "notre carrousel... est trop figé, tous les
 * photographes auront le même style") — une STRUCTURE de mise en page différente par
 * template, pas qu'une couleur : "classic" (plein écran, texte à gauche, inchangé depuis
 * toujours), "editorial" (demi-écran texte / demi-écran photo), "bold" (plein écran, texte
 * énorme centré), "minimal" (bandeau plus court, photo encadrée au centre, texte en
 * dessous — pas de texte superposé sur la photo). Le même mécanisme de rotation/points
 * (état `active`) est réutilisé par les 4 variantes.
 */
export function HeroCarousel({
  slides,
  variant = "classic",
}: {
  slides: HeroCarouselSlide[];
  variant?: StudioLayoutVariant;
}) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = setInterval(() => {
      setActive((i) => (i + 1) % slides.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [slides.length]);

  if (slides.length === 0) return null;

  const dots = slides.length > 1 && (
    <div className="absolute inset-x-0 bottom-5 flex justify-center gap-2">
      {slides.map((slide, index) => (
        <button
          key={slide.id}
          type="button"
          aria-label={`Slide ${index + 1}`}
          onClick={() => setActive(index)}
          className={`h-2 rounded-full transition-all ${
            index === active ? "w-6 bg-white" : "w-2 bg-white/50 hover:bg-white/80"
          }`}
        />
      ))}
    </div>
  );

  if (variant === "editorial") {
    // Demi-écran texte (gauche) / demi-écran photo (droite) — empilé sur mobile, photo
    // d'abord. Le texte n'est jamais superposé à l'image : ton plus "magazine".
    const slide = slides[active];
    return (
      <div className="relative flex w-full flex-col md:h-[70vh] md:min-h-[460px] md:flex-row">
        <div className="relative h-[42vh] min-h-[260px] w-full overflow-hidden bg-gray-900 md:h-full md:w-1/2">
          {slides.map((s, index) => (
            <div
              key={s.id}
              className={`absolute inset-0 transition-opacity duration-700 ${
                index === active ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
            >
              {s.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.imageUrl} alt="" className="h-full w-full object-cover" />
              )}
            </div>
          ))}
          {dots}
        </div>
        <div className="flex w-full items-center bg-white px-8 py-10 md:w-1/2 md:px-14">
          {slide?.text && (
            <p className="max-w-md font-serif text-2xl font-normal leading-snug tracking-wide text-gray-900 sm:text-3xl">
              {slide.text}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (variant === "minimal" || variant === "gallery") {
    // Bandeau court, photo encadrée au centre (pas plein écran) — texte en dessous, jamais
    // superposé. Volontairement plus aéré/discret que les autres variantes.
    const slide = slides[active];
    return (
      <div className="relative w-full bg-white px-6 pb-12 pt-14 text-center sm:pt-20">
        <div className="relative mx-auto aspect-[4/3] w-full max-w-md overflow-hidden rounded-lg bg-gray-100 shadow-sm">
          {slides.map((s, index) => (
            <div
              key={s.id}
              className={`absolute inset-0 transition-opacity duration-700 ${
                index === active ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
            >
              {s.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.imageUrl} alt="" className="h-full w-full object-cover" />
              )}
            </div>
          ))}
        </div>
        {slide?.text && (
          <p className="mx-auto mt-6 max-w-lg text-sm font-light uppercase tracking-[0.2em] text-gray-700">
            {slide.text}
          </p>
        )}
        {slides.length > 1 && (
          <div className="mt-4 flex justify-center gap-2">
            {slides.map((s, index) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Slide ${index + 1}`}
                onClick={() => setActive(index)}
                className={`h-1.5 rounded-full transition-all ${
                  index === active ? "w-5 bg-gray-900" : "w-1.5 bg-gray-300 hover:bg-gray-500"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  if (variant === "coverflow") {
    // Carrousel "éventail" (31/12/2026, retour d'Adriel sur une vidéo de référence envoyée :
    // cartes arrondies en éventail, celle du centre en focus) — fond sombre, cartes
    // positionnées par transform CSS (translateX + scale + opacity) selon leur distance à la
    // slide active, distance circulaire pour que ça boucle proprement des deux côtés.
    // Prend tout l'écran (min-h-screen, retour d'Adriel 31/12/2026 : "faudra que ça prenne
    // toute la première page... qu'on scrolle avant de voir les autres éléments") — le reste
    // de la page (portfolio, à propos...) n'apparaît qu'au scroll, contenu centré
    // verticalement dans l'écran.
    const n = slides.length;
    const slide = slides[active];
    return (
      <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-gray-950 px-6 py-16">
        <div className="relative h-[52vh] min-h-[320px] w-full sm:h-[60vh]">
          {slides.map((s, index) => {
            let dist = index - active;
            if (n > 0) {
              if (dist > n / 2) dist -= n;
              if (dist < -n / 2) dist += n;
            }
            const abs = Math.abs(dist);
            const visible = abs <= 2;
            const scale = abs === 0 ? 1 : abs === 1 ? 0.8 : 0.62;
            const opacity = !visible ? 0 : abs === 0 ? 1 : abs === 1 ? 0.55 : 0.28;
            const offset = dist * 170;
            return (
              <div
                key={s.id}
                onClick={() => visible && setActive(index)}
                className={`absolute left-1/2 top-1/2 h-full w-[220px] overflow-hidden rounded-[28px] shadow-2xl transition-all duration-700 ease-out sm:w-[320px] sm:rounded-[36px] ${
                  visible && abs > 0 ? "cursor-pointer" : ""
                }`}
                style={{
                  transform: `translate(-50%, -50%) translateX(${offset}px) scale(${scale})`,
                  opacity,
                  zIndex: 30 - abs * 10,
                  pointerEvents: visible ? "auto" : "none",
                }}
              >
                {s.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.imageUrl} alt="" className="h-full w-full object-cover" />
                )}
              </div>
            );
          })}
          {dots}
        </div>
        {slide?.text && (
          <p className="mx-auto mt-10 max-w-2xl px-6 text-center font-sans text-2xl font-semibold tracking-tight text-white sm:text-4xl">
            {slide.text}
          </p>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center">
          <svg
            className="h-6 w-6 animate-bounce text-white/50"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>
    );
  }

  // "classic" (défaut/historique) et "bold" partagent la structure plein écran ; seul le
  // traitement du texte superposé change (voir className ci-dessous).
  return (
    <div className="relative h-[60vh] min-h-[360px] w-full overflow-hidden bg-gray-900 sm:h-[70vh]">
      {slides.map((slide, index) => (
        <div
          key={slide.id}
          className={`absolute inset-0 transition-opacity duration-700 ${
            index === active ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          {slide.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={slide.imageUrl} alt="" className="h-full w-full object-cover" />
          )}
          <div className={`absolute inset-0 ${variant === "bold" ? "bg-black/45" : "bg-black/30"}`} />
          {slide.text &&
            (variant === "bold" ? (
              <div className="absolute inset-0 flex items-center justify-center px-6 text-center">
                <p className="max-w-3xl font-sans text-3xl font-black uppercase leading-tight tracking-tight text-white drop-shadow sm:text-5xl">
                  {slide.text}
                </p>
              </div>
            ) : (
              // "classic" : pas de troncature (line-clamp), le texte doit rester lisible en
              // entier. `mx-auto max-w-6xl px-6` reproduit exactement le conteneur de la
              // grille "Portfolio" (voir PortfolioGrid) : le texte démarre ainsi pile à la
              // même position horizontale que la première galerie affichée juste en dessous.
              <div className="absolute inset-0 flex items-center">
                <div className="mx-auto w-full max-w-6xl px-6">
                  <p className="max-w-4xl text-left font-serif text-xl font-semibold uppercase leading-snug tracking-wide text-white drop-shadow sm:text-3xl lg:text-4xl">
                    {slide.text}
                  </p>
                </div>
              </div>
            ))}
        </div>
      ))}
      {dots}
    </div>
  );
}
