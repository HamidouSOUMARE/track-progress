"use client";

import { useState } from "react";
import { BUILT_IN_DECKS } from "@/manabu/decks";
import { summarizeDeck } from "@/manabu/engine";
import { useManabuStore } from "@/manabu/store/manabu-store";

interface DeckLibraryProps {
  onImport: () => void;
}

/**
 * Les decks disponibles : on choisit celui des repos, on en importe un, on
 * retire un deck importé (sa progression reste, pour une réimportation).
 */
export function DeckLibrary({ onImport }: DeckLibraryProps) {
  const activeDeckId = useManabuStore((state) => state.activeDeckId);
  const imported = useManabuStore((state) => state.decks);
  const progress = useManabuStore((state) => state.progress);
  const setActiveDeck = useManabuStore((state) => state.setActiveDeck);
  const removeDeck = useManabuStore((state) => state.removeDeck);
  const [confirming, setConfirming] = useState<string | null>(null);

  const builtInIds = new Set(BUILT_IN_DECKS.map((deck) => deck.id));
  const decks = [
    ...BUILT_IN_DECKS.map((deck) => ({ deck, builtIn: true })),
    // Un deck importé ne peut pas masquer un deck intégré du même identifiant.
    ...imported.filter((deck) => !builtInIds.has(deck.id)).map((deck) => ({ deck, builtIn: false })),
  ];

  return (
    <section aria-labelledby="manabu-decks" className="flex flex-col gap-3">
      <h3 id="manabu-decks" className="text-sm font-semibold text-ink">
        Tes decks
      </h3>
      <ul className="flex flex-col gap-2">
        {decks.map(({ deck, builtIn }) => {
          const active = deck.id === activeDeckId;
          const summary = summarizeDeck(deck, progress[deck.id] ?? {});

          return (
            <li
              key={deck.id}
              className={`flex items-center gap-2 rounded-card border p-1.5 transition-colors ${
                active ? "border-accent/50 bg-accent-soft" : "border-line bg-surface-raised"
              }`}
            >
              <button
                type="button"
                aria-pressed={active}
                onClick={() => setActiveDeck(deck.id)}
                className="flex min-w-0 flex-1 flex-col items-start gap-0.5 rounded-card px-2.5 py-1.5 text-left"
              >
                <span
                  className={`w-full truncate text-sm font-bold ${active ? "text-accent" : "text-ink"}`}
                >
                  {deck.title}
                </span>
                <span className="text-xs text-ink-faint">
                  {summary.learned} / {summary.total} apprises · {builtIn ? "inclus" : "importé"}
                  {active ? " · pendant tes repos" : ""}
                </span>
              </button>

              {builtIn ? null : confirming === deck.id ? (
                <span className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    onClick={() => setConfirming(null)}
                    className="rounded-pill px-2.5 py-1.5 text-xs font-semibold text-ink-muted hover:text-ink"
                  >
                    Garder
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      removeDeck(deck.id);
                      setConfirming(null);
                    }}
                    className="rounded-pill border border-negative/40 px-2.5 py-1.5 text-xs font-semibold text-negative"
                  >
                    Retirer
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  aria-label={`Retirer ${deck.title}`}
                  onClick={() => setConfirming(deck.id)}
                  className="shrink-0 rounded-pill px-2.5 py-1.5 text-xs font-semibold text-ink-faint transition-colors hover:text-ink"
                >
                  Retirer
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {confirming ? (
        <p className="text-xs text-ink-faint">
          Ta progression sur ce deck est gardée : le réimporter reprendra là où tu en étais.
        </p>
      ) : null}
      <button
        type="button"
        onClick={onImport}
        className="min-h-12 rounded-pill border border-line text-sm font-semibold text-ink transition-colors hover:bg-surface-hover"
      >
        Importer un deck
      </button>
    </section>
  );
}
