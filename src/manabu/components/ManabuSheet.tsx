"use client";

import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import type { Box } from "@/manabu/engine";
import { useManabuStore } from "@/manabu/store/manabu-store";
import { DeckImportPanel } from "./DeckImportPanel";
import { DeckLibrary } from "./DeckLibrary";
import { MilestoneBar } from "./MilestoneBar";
import { useManabuSummary } from "./use-manabu-summary";

const NEW_PER_DAY_PRESETS = [5, 10, 15, 20] as const;
const BOXES: readonly Box[] = [1, 2, 3, 4, 5];
/** Rythme de révision de chaque boîte, du plus fragile au plus solide. */
const BOX_HINTS: Record<Box, string> = {
  1: "en apprentissage",
  2: "chaque jour",
  3: "tous les 3 jours",
  4: "chaque semaine",
  5: "toutes les 2 sem.",
};

interface ManabuSheetProps {
  open: boolean;
  onClose: () => void;
}

function formatMinutes(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, "0")}`;
}

/** Tout ce qu'on a appris pendant les repos, et les réglages de Manabu. */
export function ManabuSheet({ open, onClose }: ManabuSheetProps) {
  const summary = useManabuSummary();
  const settings = useManabuStore((state) => state.settings);
  const setEnabled = useManabuStore((state) => state.setEnabled);
  const setNewPerDay = useManabuStore((state) => state.setNewPerDay);
  const [importing, setImporting] = useState(false);
  const close = () => {
    setImporting(false);
    onClose();
  };

  return (
    <Sheet open={open} title="Manabu" onClose={close}>
      {importing ? (
        <DeckImportPanel onBack={() => setImporting(false)} onImported={() => setImporting(false)} />
      ) : summary ? (
        <div className="flex flex-col gap-6">
          <header className="flex flex-col gap-1">
            <span className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">
              Manabu
            </span>
            <h2 className="text-2xl font-black text-ink">{summary.deck.title}</h2>
          </header>

          <section aria-label="Avancement" className="flex flex-col gap-3">
            <MilestoneBar milestone={summary.progress.milestone} />
            <p className="text-sm text-ink-muted">
              <span className="font-bold text-ink">{summary.progress.learned}</span> cartes
              apprises sur {summary.progress.total}
              {summary.progress.mastered > 0
                ? ` · ${summary.progress.mastered} maîtrisée${summary.progress.mastered > 1 ? "s" : ""}`
                : ""}
            </p>
          </section>

          <section aria-label="Cartes par boîte" className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-ink">Tes cartes par boîte</h3>
            <ul className="flex flex-col gap-1.5">
              {BOXES.map((box) => {
                const count = summary.progress.boxes[box];
                const share = summary.progress.seen > 0 ? count / summary.progress.seen : 0;

                return (
                  <li key={box} className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-3">
                    <span className="flex flex-col leading-tight">
                      <span className="text-xs font-semibold text-ink">Boîte {box}</span>
                      <span className="text-xs text-ink-faint">{BOX_HINTS[box]}</span>
                    </span>
                    <span aria-hidden="true" className="h-2 overflow-hidden rounded-pill bg-line">
                      <span
                        className="block h-full rounded-pill bg-accent"
                        style={{ width: `${share * 100}%` }}
                      />
                    </span>
                    <span className="tabular text-right text-sm font-bold text-ink">{count}</span>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-ink-faint">
              {summary.progress.unseen} carte{summary.progress.unseen > 1 ? "s" : ""} pas encore
              découverte{summary.progress.unseen > 1 ? "s" : ""}. Au fil des semaines, la masse
              glisse vers la boîte 5.
            </p>
          </section>

          <section aria-label="Activité" className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1 rounded-card border border-accent/25 bg-accent-soft p-4">
              <span className="text-xs font-medium tracking-wide text-ink-faint uppercase">
                Aujourd&apos;hui
              </span>
              <span className="tabular text-2xl leading-none font-black text-accent">
                {summary.today.reviews}
              </span>
              <span className="text-xs text-ink-faint">
                révision{summary.today.reviews > 1 ? "s" : ""} · {formatMinutes(summary.today.minutes)}
              </span>
            </div>
            <div className="flex flex-col gap-1 rounded-card border border-line bg-surface p-4">
              <span className="text-xs font-medium tracking-wide text-ink-faint uppercase">
                Depuis le début
              </span>
              <span className="tabular text-2xl leading-none font-black text-ink">
                {formatMinutes(summary.overall.minutes)}
              </span>
              <span className="text-xs text-ink-faint">
                sur {summary.overall.days} séance{summary.overall.days > 1 ? "s" : ""}
              </span>
            </div>
          </section>

          <DeckLibrary onImport={() => setImporting(true)} />

          <section aria-label="Réglages" className="flex flex-col gap-4 border-t border-line pt-5">
            <div className="flex items-center justify-between gap-4">
              <span className="flex flex-col">
                <span className="text-sm font-semibold text-ink">Cartes pendant les repos</span>
                <span className="text-xs text-ink-faint">À partir d&apos;une minute de repos</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.enabled}
                aria-label="Cartes pendant les repos"
                onClick={() => setEnabled(!settings.enabled)}
                className={`relative h-7 w-12 shrink-0 rounded-pill transition-colors ${
                  settings.enabled ? "bg-accent" : "bg-line"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-1 left-0 size-5 rounded-pill bg-ink transition-transform ${
                    settings.enabled ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-semibold text-ink">Nouvelles cartes par jour</legend>
              <div className="grid grid-cols-4 gap-2">
                {NEW_PER_DAY_PRESETS.map((count) => (
                  <button
                    key={count}
                    type="button"
                    aria-pressed={settings.newPerDay === count}
                    onClick={() => setNewPerDay(count)}
                    className={`min-h-11 rounded-pill border text-sm font-bold transition-colors ${
                      settings.newPerDay === count
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-line text-ink-muted hover:bg-surface-hover hover:text-ink"
                    }`}
                  >
                    {count}
                  </button>
                ))}
              </div>
              <p className="text-xs text-ink-faint">
                Chaque nouvelle carte revient les jours suivants : un quota trop haut finit par
                remplir tes repos de révisions.
              </p>
            </fieldset>
          </section>
        </div>
      ) : (
        <p className="text-sm text-ink-muted">Aucun deck sélectionné.</p>
      )}
    </Sheet>
  );
}
