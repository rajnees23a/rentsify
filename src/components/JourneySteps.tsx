"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

type Step = {
  // A rendered icon element (e.g. <WalletIcon className="w-5 h-5" />), not a
  // component reference -- this is a Client Component, so the parent Server
  // Component can't hand it a function (icons aren't serializable across
  // that boundary), only already-rendered JSX.
  icon: ReactNode;
  title: string;
  body: string;
};

// "How it works" -- three steps that light up in sequence as the section
// enters view, with a connecting line (desktop only) that grows alongside
// them, rather than all three just fading in together. One IntersectionObserver
// on the whole row, kept alive for the section's whole lifetime (never
// disconnected after the first trigger) so the sequence resets when the
// section scrolls out of view and replays every time it scrolls back in,
// in either direction -- not just once. The staggering itself is plain
// setTimeout + CSS transitions, so there's no continuous animation loop;
// reduced-motion users get the end state immediately and skip the
// hide/replay cycle entirely.
export default function JourneySteps({ steps }: { steps: Step[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0); // how many steps have activated
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const clearTimers = () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          clearTimers();
          if (reduceMotion) {
            setActive(steps.length);
            observer.unobserve(el);
            return;
          }
          steps.forEach((_, i) => {
            timersRef.current.push(
              setTimeout(() => setActive((a) => Math.max(a, i + 1)), i * 260)
            );
          });
        } else if (!reduceMotion) {
          clearTimers();
          setActive(0);
        }
      },
      { threshold: 0.25, rootMargin: "0px 0px -18% 0px" }
    );
    observer.observe(el);
    return () => {
      clearTimers();
      observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lineProgress = steps.length > 1 ? Math.max(0, active - 1) / (steps.length - 1) : 0;

  return (
    <div ref={ref} className="relative mt-8">
      {/* connecting line, desktop only */}
      <div className="hidden sm:block absolute top-5 left-[calc(100%/6)] right-[calc(100%/6)] h-0.5 bg-ink-100">
        <div
          className="h-full bg-brand-400 transition-[width] duration-500 ease-out"
          style={{ width: `${lineProgress * 100}%` }}
        />
      </div>

      <div className="grid sm:grid-cols-3 gap-4 relative">
        {steps.map((step, i) => {
          const isActive = active > i;
          return (
            <div
              key={step.title}
              className={`card p-6 transition-all duration-500 ease-out ${
                isActive ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors duration-300 ${
                  isActive ? "bg-brand-500 text-white" : "bg-brand-50 text-brand-600"
                }`}
              >
                {step.icon}
              </div>
              <p className="text-xs font-semibold text-ink-400 mt-4">STEP {i + 1}</p>
              <h3 className="font-semibold text-ink-900 mt-1">{step.title}</h3>
              <p className="text-sm text-ink-500 mt-1.5 leading-relaxed">{step.body}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
