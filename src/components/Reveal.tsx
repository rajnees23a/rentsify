"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  children: React.ReactNode;
  className?: string;
  /** Stagger delay in ms -- used for card grids etc. */
  delay?: number;
  /** "up" (default, small translateY), "none" (fade only, for large images
   * where a vertical shift would look like a jump rather than a reveal), or
   * "left"/"right" (small translateX, for two-column image+text sections
   * that should feel like they're entering from the gutter). */
  variant?: "up" | "none" | "left" | "right";
  as?: "div" | "li";
};

// Lightweight, dependency-free scroll-reveal: IntersectionObserver toggles
// `visible` every time the element crosses the threshold -- both entering
// AND leaving -- and a plain CSS transition (opacity + transform) does the
// rest, no per-frame JS, no scroll listener. This is a proper enter/leave
// lifecycle rather than a one-shot "hasAnimated" flag: nothing is ever
// unobserved after the first trigger, so scrolling back up resets the
// element and scrolling back down replays the reveal, repeatably, in either
// direction. The symmetric rootMargin (shrinks the viewport by the same
// amount on both edges) keeps enter/exit from feeling lopsided.
// Under `prefers-reduced-motion: reduce`, the element is revealed once and
// then left alone -- reduced-motion users shouldn't be forced through a
// hide/show cycle every time they scroll past a section.
export default function Reveal({ children, className = "", delay = 0, variant = "up", as = "div" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          if (reduceMotion) observer.unobserve(el);
        } else if (!reduceMotion) {
          setVisible(false);
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -12% 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const Tag = as as any;
  return (
    <Tag
      ref={ref}
      className={`transition-[opacity,transform] duration-700 ease-out will-change-transform ${
        visible
          ? "opacity-100 translate-y-0 translate-x-0"
          : variant === "up"
          ? "opacity-0 translate-y-5"
          : variant === "left"
          ? "opacity-0 -translate-x-6"
          : variant === "right"
          ? "opacity-0 translate-x-6"
          : "opacity-0"
      } ${className}`}
      style={{ transitionDelay: visible ? `${delay}ms` : "0ms" }}
    >
      {children}
    </Tag>
  );
}
