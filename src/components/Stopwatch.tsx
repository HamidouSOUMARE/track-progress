"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { formatCountdown } from "@/lib/session";
import { elapsedMs, isIdle, isRunning } from "@/lib/stopwatch";
import { useWakeLock } from "@/lib/use-wake-lock";
import { useTrackerStore } from "@/store/tracker-store";

interface StopwatchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const TICK_MS = 200;
const RADIUS = 104;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Rafraîchit l'heure tant que le chrono tourne, et seulement alors. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) {
      return;
    }

    // Un chrono relancé part d'un instant postérieur : l'écart reste borné à 0
    // jusqu'au premier battement, sans à-coup.
    const id = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(id);
  }, [active]);

  return now;
}

export function StopwatchIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="14" r="7.5" />
      <path d="M12 14V10.5M10 2.5h4M18.5 6.5l-1.3 1.3" />
    </svg>
  );
}

/**
 * Chrono libre, accessible de partout : une pastille flottante le lance ou
 * montre le temps écoulé ; un appui l'ouvre en grand. Réduit, il continue.
 */
export function Stopwatch({ open, onOpenChange }: StopwatchProps) {
  const stopwatch = useTrackerStore((state) => state.stopwatch);
  const resume = useTrackerStore((state) => state.resumeStopwatch);
  const pause = useTrackerStore((state) => state.pauseStopwatch);
  const restart = useTrackerStore((state) => state.restartStopwatch);
  const clear = useTrackerStore((state) => state.clearStopwatch);
  const reduceMotion = useReducedMotion();

  const running = isRunning(stopwatch);
  const idle = isIdle(stopwatch);
  const now = useNow(running);
  const elapsed = elapsedMs(stopwatch, now) / 1000;
  const display = formatCountdown(Math.floor(elapsed));
  // L'anneau fait le tour en une minute : on lit les secondes d'un coup d'œil.
  const sweep = (elapsed % 60) / 60;

  useWakeLock(open && running);

  useEffect(() => {
    if (!open) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onOpenChange(false);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  return (
    <>
      <motion.button
        type="button"
        layout
        onClick={() => {
          if (idle) {
            restart();
          }
          onOpenChange(true);
        }}
        aria-label={idle ? "Lancer le chrono" : `Ouvrir le chrono — ${display}${running ? "" : ", en pause"}`}
        className={`fixed right-4 bottom-4 z-30 flex items-center gap-2 rounded-pill border shadow-lift transition-colors ${
          idle
            ? "border-line bg-surface-raised px-3.5 py-2.5 text-ink-muted hover:text-ink"
            : "border-accent/40 bg-surface-raised px-4 py-2.5 text-ink"
        }`}
      >
        {idle ? (
          <>
            <StopwatchIcon />
            <span className="text-sm font-semibold">Chrono</span>
          </>
        ) : (
          <>
            <span
              aria-hidden="true"
              className={`size-2 rounded-pill ${
                running ? "animate-pulse bg-accent" : "bg-ink-faint"
              }`}
            />
            <span
              className={`tabular text-sm font-bold ${running ? "text-ink" : "text-ink-muted"}`}
            >
              {display}
            </span>
          </>
        )}
      </motion.button>

      <AnimatePresence>
        {open ? (
          <motion.div
            role="timer"
            aria-label="Chrono"
            aria-live="off"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-70 flex flex-col items-center justify-center gap-8 bg-base px-6"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(55% 35% at 50% 45%, var(--color-surface-raised), transparent 70%)",
              }}
            />

            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="absolute top-5 right-5 rounded-pill border border-line px-3.5 py-1.5 text-xs font-semibold text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
            >
              Réduire
            </button>

            <div className="relative flex flex-col items-center">
              <motion.svg
                viewBox="0 0 240 240"
                className="size-64 sm:size-72"
                initial={{ scale: reduceMotion ? 1 : 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 26 }}
              >
                <circle
                  cx="120"
                  cy="120"
                  r={RADIUS}
                  fill="none"
                  stroke="var(--color-line)"
                  strokeWidth="8"
                />
                <circle
                  cx="120"
                  cy="120"
                  r={RADIUS}
                  fill="none"
                  stroke={running ? "var(--color-accent)" : "var(--color-ink-faint)"}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={CIRCUMFERENCE}
                  strokeDashoffset={CIRCUMFERENCE * (1 - sweep)}
                  transform="rotate(-90 120 120)"
                  // Au passage de la minute, l'anneau repart sans balayer à l'envers.
                  style={{ transition: sweep < 0.02 ? "none" : `stroke-dashoffset ${TICK_MS}ms linear` }}
                />
              </motion.svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
                <span
                  className={`tabular text-6xl leading-none font-black ${
                    running ? "text-ink" : "text-ink-muted"
                  }`}
                >
                  {display}
                </span>
                <span className="text-xs font-medium tracking-[0.2em] text-ink-faint uppercase">
                  {running ? "Chrono" : "En pause"}
                </span>
              </div>
            </div>

            <p className="relative max-w-xs text-center text-sm text-ink-muted">
              Ton repos, à ta façon. Réduis-le pour noter ta série : il continue de tourner.
            </p>

            <div className="relative flex flex-col items-center gap-5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={restart}
                  className="rounded-pill border border-line px-5 py-3 text-sm font-semibold text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                >
                  Repartir de 0
                </button>
                <button
                  type="button"
                  onClick={running ? pause : resume}
                  className="min-w-32 rounded-pill bg-accent px-6 py-3 text-sm font-bold text-accent-ink transition-transform active:scale-95"
                >
                  {running ? "Pause" : "Reprendre"}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  clear();
                  onOpenChange(false);
                }}
                className="text-xs font-semibold text-ink-faint underline-offset-4 transition-colors hover:text-negative hover:underline"
              >
                Arrêter le chrono
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
