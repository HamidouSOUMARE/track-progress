"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { findDeck } from "@/manabu/decks";
import {
  nextCard,
  nextReadyAt,
  practiceCard,
  toDay,
  type Card,
  type DeckProgress,
} from "@/manabu/engine";
import { useManabuStore } from "@/manabu/store/manabu-store";
import { useRestSession } from "@/manabu/store/session-store";
import { MilestoneBar } from "./MilestoneBar";
import { useManabuSummary } from "./use-manabu-summary";

const EMPTY_PROGRESS: DeckProgress = {};
const NO_CARDS: readonly string[] = [];
/** Le temps de voir si le choix était le bon, avant la carte suivante. */
const MCQ_FEEDBACK_MS = 900;
/** Nouvelles cartes ajoutées d'un coup quand on en redemande. */
export const EXTRA_NEW_CARDS = 5;
/** Rafraîchit le décompte « reviennent dans X min » de l'écran d'attente. */
const CLOCK_TICK_MS = 10_000;

interface RestCardsProps {
  /** Masque les cartes pour ce repos seulement. */
  onHide: () => void;
}

/** L'heure courante, rafraîchie de temps en temps pendant le repos. */
function useNow(): string {
  const [now, setNow] = useState(() => new Date().toISOString());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date().toISOString()), CLOCK_TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  return now;
}

/**
 * Les cartes pendant le repos, une à la fois. La fin du repos démonte ce
 * composant : la carte en cours est coupée sans être notée et reviendra.
 * Le programme du jour fini, on peut demander de nouvelles cartes ou passer
 * en révision libre plutôt que de rester devant un écran vide.
 */
export function RestCards({ onHide }: RestCardsProps) {
  const activeDeckId = useManabuStore((state) => state.activeDeckId);
  const decks = useManabuStore((state) => state.decks);
  const progress = useManabuStore((state) => state.progress);
  const newPerDay = useManabuStore((state) => state.settings.newPerDay);
  const review = useManabuStore((state) => state.review);
  // Un repos dure quelques minutes : le jour est figé à son début.
  const [today] = useState(() => toDay(new Date()));
  // La file n'avance qu'à une réponse (ou quand l'attente se termine) : une carte
  // en apprentissage qui redevient disponible ne remplace pas celle qu'on lit.
  const [queuedAt, setQueuedAt] = useState(() => new Date().toISOString());
  const refreshQueue = () => setQueuedAt(new Date().toISOString());
  const [justAnswered, setJustAnswered] = useState<string | undefined>(undefined);

  const bonusNew = useRestSession((state) => (state.day === today ? state.bonusNew : 0));
  const practicing = useRestSession((state) => state.day === today && state.practicing);
  const practiced = useRestSession((state) => (state.day === today ? state.practiced : NO_CARDS));
  const addNewCards = useRestSession((state) => state.addNewCards);
  const startPractice = useRestSession((state) => state.startPractice);
  const markPracticed = useRestSession((state) => state.markPracticed);

  const summary = useManabuSummary();
  const deck = findDeck(activeDeckId, decks);
  const deckProgress = deck ? (progress[deck.id] ?? EMPTY_PROGRESS) : EMPTY_PROGRESS;
  const next = deck
    ? nextCard(deck, deckProgress, { today, now: queuedAt, newPerDay: newPerDay + bonusNew, justAnswered })
    : null;
  const practice =
    deck && !next && practicing ? practiceCard(deck, deckProgress, practiced) : null;

  return (
    <section aria-label="Cartes Manabu" className="flex min-h-0 w-full flex-1 flex-col gap-3">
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

      {/* Le paquet en cours reste sous les yeux : chaque carte apprise le fait avancer. */}
      {summary ? <MilestoneBar milestone={summary.progress.milestone} compact /> : null}

      {deck && next ? (
        <CardView
          // Une nouvelle révision de la même carte repart d'un recto caché.
          key={`${next.card.id}-${deckProgress[next.card.id]?.reviews ?? 0}`}
          card={next.card}
          badge={next.isNew ? "Nouvelle carte" : null}
          onAnswer={(correct, durationMs) => {
            setJustAnswered(next.card.id);
            refreshQueue();
            review({ deckId: deck.id, cardId: next.card.id, correct, durationMs, now: new Date() });
          }}
        />
      ) : deck && practice ? (
        <CardView
          key={`practice-${practice.id}-${practiced.length}`}
          card={practice}
          badge="Révision libre"
          // La révision libre entraîne sans déplacer la carte dans ses boîtes.
          onAnswer={() => {
            refreshQueue();
            markPracticed(today, practice.id);
          }}
        />
      ) : deck ? (
        <DoneForNow
          readyAt={nextReadyAt(deck, deckProgress, { today, now: queuedAt })}
          onReady={refreshQueue}
          canLearnMore={deck.cards.some((card) => deckProgress[card.id] === undefined)}
          canPractice={Object.keys(deckProgress).length > 0}
          onLearnMore={() => addNewCards(today, EXTRA_NEW_CARDS)}
          onPractice={() => startPractice(today)}
        />
      ) : (
        <p className="rounded-card border border-line bg-surface p-5 text-sm text-ink-muted">
          Aucun deck sélectionné.
        </p>
      )}
    </section>
  );
}

interface DoneForNowProps {
  readyAt: string | null;
  /** La carte attendue est disponible : la file doit être recalculée. */
  onReady: () => void;
  canLearnMore: boolean;
  canPractice: boolean;
  onLearnMore: () => void;
  onPractice: () => void;
}

/** Programme du jour terminé : on dit quand la suite arrive et on propose de continuer. */
function DoneForNow({
  readyAt,
  onReady,
  canLearnMore,
  canPractice,
  onLearnMore,
  onPractice,
}: DoneForNowProps) {
  const now = useNow();
  const readyRef = useRef(onReady);

  useEffect(() => {
    readyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    if (!readyAt) {
      return;
    }
    const id = window.setTimeout(
      () => readyRef.current(),
      Math.max(0, Date.parse(readyAt) - Date.now()),
    );
    return () => window.clearTimeout(id);
  }, [readyAt]);

  const minutes = readyAt
    ? Math.max(1, Math.ceil((Date.parse(readyAt) - Date.parse(now)) / 60_000))
    : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 rounded-card border border-line bg-surface p-5">
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
        <p className="text-xl font-bold text-balance text-ink">Programme du jour fait</p>
        <p className="text-sm leading-relaxed text-ink-muted">
          {minutes
            ? `Des cartes en cours d'apprentissage reviennent dans ${minutes} min.`
            : "Les cartes déjà vues reviendront à leur date."}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        {canLearnMore ? (
          <button
            type="button"
            onClick={onLearnMore}
            className="min-h-14 rounded-pill bg-accent text-base font-bold text-accent-ink transition-transform active:scale-95"
          >
            {EXTRA_NEW_CARDS} nouvelles cartes
          </button>
        ) : null}
        {canPractice ? (
          <button
            type="button"
            onClick={onPractice}
            className="min-h-14 rounded-pill border border-line text-base font-semibold text-ink transition-colors hover:bg-surface-hover"
          >
            Révision libre
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Temps passé sur la carte, mesuré au moment de la réponse. */
function elapsedSince(start: number | null): number {
  return start === null ? 0 : Date.now() - start;
}

interface CardViewProps {
  card: Card;
  /** Pastille au-dessus de la carte : nouvelle carte, révision libre. */
  badge: string | null;
  onAnswer: (correct: boolean, durationMs: number) => void;
}

function CardView({ card, badge, onAnswer }: CardViewProps) {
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
      className="flex min-h-0 flex-1 flex-col gap-4 rounded-card border border-line bg-surface p-5 shadow-card"
    >
      {badge ? (
        <span className="self-start rounded-pill bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
          {badge}
        </span>
      ) : null}

      {card.kind === "flashcard" ? (
        <>
          {/* Le recto prend toute la place libre ; les réponses restent sous le pouce. */}
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <p
              className={`text-center font-bold text-ink [overflow-wrap:anywhere] ${
                [...card.front].length <= 3 ? "text-9xl leading-none" : "text-3xl text-balance"
              }`}
            >
              {card.front}
            </p>
          </div>

          <div aria-live="polite" className="min-h-16 text-center">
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
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <p className="text-center text-2xl font-bold text-balance text-ink">{card.question}</p>
          </div>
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
