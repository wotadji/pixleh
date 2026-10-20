"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Révélation au scroll (fondu + léger glissement vers le haut) pour la page marketing —
 * demande d'Adriel (20/10/2026, motion design de la page d'accueil).
 *
 * Aucune dépendance : IntersectionObserver + classes CSS (voir .reveal dans globals.css).
 * Le rendu serveur est VISIBLE (pas de contenu masqué sans JS ni de flash au chargement) :
 * au montage, seuls les éléments situés sous la ligne de flottaison passent en "caché" puis
 * sont révélés quand ils entrent dans le viewport. `delay` (ms) sert à décaler les éléments
 * d'une même rangée (effet cascade). Respecte prefers-reduced-motion (voir globals.css).
 */
export function Reveal({
  children,
  delay = 0,
  className = "",
  as: Tag = "div",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "section" | "span";
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [state, setState] = useState<"init" | "hidden" | "shown">("init");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Déjà visible au chargement (haut de page) : on ne l'anime pas, pour éviter un
    // clignotement masqué → révélé.
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
    if (typeof IntersectionObserver === "undefined") return;
    setState("hidden");
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setState("shown");
          io.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const cls = `${className} ${state === "hidden" ? "reveal" : state === "shown" ? "reveal reveal-in" : ""}`.trim();
  const style = state === "init" ? undefined : { transitionDelay: `${delay}ms` };

  const setRef = (node: HTMLElement | null) => {
    ref.current = node;
  };
  if (Tag === "span") {
    return (
      <span ref={setRef} className={cls} style={style}>
        {children}
      </span>
    );
  }
  if (Tag === "section") {
    return (
      <section ref={setRef} className={cls} style={style}>
        {children}
      </section>
    );
  }
  return (
    <div ref={setRef} className={cls} style={style}>
      {children}
    </div>
  );
}
