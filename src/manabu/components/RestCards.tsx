"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { findDeck } from "@/manabu/decks";
import { nextCard, toDay, type Card, type DeckProgress } from "@/manabu/engine";
import { useManabuStore } from "@/manabu/store/manabu-store";

const EMPTY_PROGRESS: DeckProgress = {};
/** Le temps de voir si le choix était le bon, avant la carte suivante. */
const MCQ_FEEDBACK_MS = 900;

interface RestCardsProps {
  /** Masque les cartes pour ce repos seulement. */
  onHide: () => void;
}

/**
 * Les cartes pendant le repos, une à la fois. La fin du repos démonte ce
 * composant : la carte en cours est coupée sans être notée et reviendra.
 */
export function RestCards({ onHide }: RestCardsProps) {
  const activeDeckId = useManabuStore((state) => state.activeDeckId);
  const decks = useManabuStore((state) => state.decks);
  const progress = useManabuStore((state) => state.progress);
  const newPerDay = useManabuStore((state) => state.settings.newPerDay);
  const review = useManabuStore((state) => state.review);
  // Un repos dure quelques minutes : le jour est figé à son début.
  const [today] = useState(() => toDay(new Date()));
  const [justAnswered, setJustAnswered] = useState<string | undefined>(undefined);

  const deck = findDeck(activeDeckId, decks);
  const deckProgress = deck ? (progress[deck.id] ?? EMPTY_PROGRESS) : EMPTY_PROGRESS;
  const next = deck ? nextCard(deck, deckProgress, { today, newPerDay, justAnswered }) : null;

  return (
    <section aria-label="Cartes Manabu" className="flex w-full flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="truncate text-xs font-semibold tracking-[0.2em] text-ink-faint uppercase">
          {deck?.title ?? "Manabu"}
        </span>
        <button
          type="button"
          onClick={onHide}
          className="shrink-0 rounded-pill px-3 py-1.5 text-xs font-semibold text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
        >
          Masquer
        </button>
      </div>

      {deck && next ? (
        <CardView
          // Une nouvelle révision de la même carte repart d'un recto caché.
          key={`${next.card.id}-${deckProgress[next.card.id]?.reviews ?? 0}`}
          card={next.card}
          isNew={next.isNew}
          onAnswer={(correct, durationMs) => {
            setJustAnswered(next.card.id);
            review({ deckId: deck.id, cardId: next.card.id, correct, durationMs, now: new Date() });
          }}
        />
      ) : (
        <p className="rounded-card border border-line bg-surface p-5 text-sm leading-relaxed text-ink-muted">
          {deck
            ? "Rien à réviser pour l'instant : les prochaines cartes reviendront à leur date. Souffle, tu as bien travaillé."
            : "Aucun deck sélectionné."}
        </p>
      )}
    </section>
  );
}

/** Temps passé sur la carte, mesuré au moment de la réponse. */
function elapsedSince(start: number | null): number {
  return start === null ? 0 : Date.now() - start;
}

interface CardViewProps {
  card: Card;
  isNew: boolean;
  onAnswer: (correct: boolean, durationMs: number) => void;
}

function CardView({ card, isNew, onAnswer }: CardViewProps) {
  const reduceMotion = useReducedMotion();
  const shownAt = useRef<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const pending = useRef<{ correct: boolean; durationMs: number } | null>(null);
  const feedbackTimer = useRef<number | null>(null);
  const answerRef = useRef(onAnswer);

  useEffect(() => {
    answerRef.current = onAnswer;
  }, [onAnswer]);

  useEffect(() => {
    shownAt.current = Date.now();
  }, []);

  // Un QCM répondu juste avant la fin du repos compte quand même, une seule fois.
  useEffect(
    () => () => {
      if (feedbackTimer.current !== null) {
        window.clearTimeout(feedbackTimer.current);
      }
      const answer = pending.current;
      pending.current = null;
      if (answer) {
        answerRef.current(answer.correct, answer.durationMs);
      }
    },
    [],
  );

  const elapsed = () => elapsedSince(shownAt.current);

  const choose = (index: number) => {
    if (card.kind !== "mcq" || chosen !== null) {
      return;
    }
    setChosen(index);
    pending.current = { correct: index === card.answerIndex, durationMs: elapsed() };
    feedbackTimer.current = window.setTimeout(() => {
      feedbackTimer.current = null;
      const answer = pending.current;
      pending.current = null;
      if (answer) {
        answerRef.current(answer.correct, answer.durationMs);
      }
    }, MCQ_FEEDBACK_MS);
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5 shadow-card"
    >
      {isNew ? (
        <span className="self-start rounded-pill bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
          Nouvelle carte
        </span>
      ) : null}

      {card.kind === "flashcard" ? (
        <>
          <p
            className={`text-center font-bold text-ink [overflow-wrap:anywhere] ${
              [...card.front].length <= 3 ? "text-7xl leading-none" : "text-2xl text-balance"
            }`}
          >
            {card.front}
          </p>

          <div aria-live="polite" className="min-h-14 text-center">
            {revealed ? (
              <div className="flex flex-col gap-1">
                <p className="text-xl font-bold text-ink">{card.back}</p>
                {card.note ? <p className="text-xs text-ink-faint">{card.note}</p> : null}
              </div>
            ) : (
              <p className="text-sm text-ink-faint">Cherche la réponse avant de retourner la carte.</p>
            )}
          </div>

          {revealed ? (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onAnswer(false, elapsed())}
                className="min-h-14 rounded-pill border border-line text-base font-semibold text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
              >
                À revoir
              </button>
              <button
                type="button"
                onClick={() => onAnswer(true, elapsed())}
                className="min-h-14 rounded-pill bg-accent text-base font-bold text-accent-ink transition-transform active:scale-95"
              >
                Je savais
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="min-h-14 rounded-pill bg-surface-raised text-base font-bold text-ink transition-colors hover:bg-surface-hover"
            >
              Voir la réponse
            </button>
          )}
        </>
      ) : (
        <>
          <p className="text-center text-xl font-bold text-balance text-ink">{card.question}</p>
          <div className="grid gap-2">
            {card.choices.map((choice, index) => {
              const isAnswer = index === card.answerIndex;
              const state =
                chosen === null
                  ? "idle"
                  : isAnswer
                    ? "right"
                    : index === chosen
                      ? "wrong"
                      : "faded";

              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => choose(index)}
                  disabled={chosen !== null}
                  aria-pressed={chosen === index}
                  className={`min-h-12 rounded-card border px-4 text-left text-base font-semibold transition-colors ${
                    state === "right"
                      ? "border-positive bg-positive/15 text-ink"
                      : state === "wrong"
                        ? "border-negative bg-negative/15 text-ink"
                        : state === "faded"
                          ? "border-line text-ink-faint"
                          : "border-line text-ink hover:bg-surface-hover"
                  }`}
                >
                  {choice}
                </button>
              );
            })}
          </div>
          <div aria-live="polite" className="min-h-5 text-center text-sm">
            {chosen !== null ? (
              <span className={chosen === card.answerIndex ? "text-positive" : "text-negative"}>
                {chosen === card.answerIndex ? "Bonne réponse" : "Pas cette fois"}
              </span>
            ) : null}
          </div>
          {chosen !== null && card.note ? (
            <p className="text-center text-xs text-ink-faint">{card.note}</p>
          ) : null}
        </>
      )}
    </motion.article>
  );
}
