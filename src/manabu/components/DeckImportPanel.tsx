"use client";

import { useRef, useState } from "react";
import { downloadJson } from "@/lib/backup";
import { BUILT_IN_DECKS } from "@/manabu/decks";
import { deckPrompt, exampleDeckJson } from "@/manabu/deck-prompt";
import {
  MAX_DECK_TEXT_LENGTH,
  diffDeck,
  readDeckText,
  type Deck,
  type DeckParseResult,
} from "@/manabu/engine";
import { useManabuStore } from "@/manabu/store/manabu-store";

const RESERVED_IDS = BUILT_IN_DECKS.map((deck) => deck.id);

type CopyState = "idle" | "copied" | "failed";

interface DeckImportPanelProps {
  onBack: () => void;
  /** Le deck est importé et devenu le deck actif. */
  onImported: () => void;
}

/** « 1 carte ajoutée », « 3 cartes ajoutées » : l'adjectif s'accorde aussi. */
function cards(count: number, adjective = ""): string {
  const s = count > 1 ? "s" : "";
  return `${count} carte${s}${adjective ? ` ${adjective}${s}` : ""}`;
}

/**
 * Importer un deck : demander le JSON à une IA avec le prompt fourni, le coller
 * (ou choisir un fichier), le vérifier, puis l'ajouter. Rien n'est enregistré
 * avant la confirmation.
 */
export function DeckImportPanel({ onBack, onImported }: DeckImportPanelProps) {
  const decks = useManabuStore((state) => state.decks);
  const importDeck = useManabuStore((state) => state.importDeck);
  const [topic, setTopic] = useState("");
  const [copy, setCopy] = useState<CopyState>("idle");
  const [text, setText] = useState("");
  const [result, setResult] = useState<DeckParseResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const prompt = deckPrompt(topic);

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  };

  const check = (content: string) => setResult(readDeckText(content, RESERVED_IDS));

  const handleFile = async (file: File) => {
    if (file.size > MAX_DECK_TEXT_LENGTH) {
      setResult({ ok: false, errors: ["Ce fichier est trop lourd pour un deck (2 Mo au plus)."] });
      return;
    }
    try {
      const content = await file.text();
      setText(content);
      check(content);
    } catch {
      setResult({ ok: false, errors: ["Impossible de lire ce fichier."] });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <button
          type="button"
          onClick={onBack}
          className="self-start rounded-pill border border-line px-3 py-1.5 text-xs font-semibold text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
        >
          ← Retour
        </button>
        <h2 className="text-2xl font-black text-ink">Importer un deck</h2>
        <p className="text-sm text-ink-muted">
          Un deck est un texte JSON. Le plus simple : le demander à une IA avec le prompt
          ci-dessous, puis coller sa réponse ici.
        </p>
      </header>

      <section aria-labelledby="deck-import-ai" className="flex flex-col gap-3">
        <h3 id="deck-import-ai" className="text-sm font-semibold text-ink">
          1. Demander le deck à une IA
        </h3>
        <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-muted">
          Sujet du deck
          <input
            type="text"
            value={topic}
            onChange={(event) => {
              setTopic(event.target.value);
              setCopy("idle");
            }}
            placeholder="Ex. les 50 kanji les plus courants"
            className="rounded-card border border-line bg-surface-raised px-3 py-2.5 text-base text-ink outline-none placeholder:text-ink-faint focus-visible:border-accent"
          />
        </label>
        <button
          type="button"
          onClick={copyPrompt}
          className="min-h-12 rounded-pill border border-line text-sm font-semibold text-ink transition-colors hover:bg-surface-hover"
        >
          Copier le prompt
        </button>
        <p aria-live="polite" className="min-h-4 text-xs">
          {copy === "copied" ? (
            <span className="text-positive">
              Prompt copié : colle-le dans ChatGPT, Claude ou une autre IA.
            </span>
          ) : copy === "failed" ? (
            <span className="text-negative">
              Copie impossible ici : ouvre le prompt ci-dessous et sélectionne-le.
            </span>
          ) : null}
        </p>
        <details className="rounded-card border border-line bg-surface-raised">
          <summary className="cursor-pointer px-4 py-3 text-xs font-semibold text-ink-muted">
            Voir le prompt
          </summary>
          <pre className="max-h-64 overflow-auto px-4 pb-4 text-xs leading-relaxed whitespace-pre-wrap text-ink-muted select-all">
            {prompt}
          </pre>
        </details>
      </section>

      <section aria-labelledby="deck-import-paste" className="flex flex-col gap-3">
        <h3 id="deck-import-paste" className="text-sm font-semibold text-ink">
          2. Coller le résultat
        </h3>
        <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-muted">
          JSON du deck
          <textarea
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setResult(null);
            }}
            rows={6}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            placeholder='{ "formatVersion": 1, "id": "…", "title": "…", "cards": [ … ] }'
            className="rounded-card border border-line bg-surface-raised px-3 py-2.5 font-mono text-base text-ink outline-none placeholder:text-ink-faint focus-visible:border-accent"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-11 rounded-pill border border-line text-xs font-semibold text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            Choisir un fichier
          </button>
          <button
            type="button"
            onClick={() => downloadJson(exampleDeckJson(), "deck-exemple")}
            className="min-h-11 rounded-pill border border-line text-xs font-semibold text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            Télécharger l&apos;exemple
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          aria-label="Fichier du deck"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) {
              void handleFile(file);
            }
          }}
        />
        <button
          type="button"
          onClick={() => check(text)}
          disabled={text.trim() === ""}
          className="min-h-12 rounded-pill bg-surface-raised text-sm font-bold text-ink transition-colors hover:bg-surface-hover disabled:text-ink-faint"
        >
          Vérifier le deck
        </button>
      </section>

      {result && !result.ok ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-card border border-negative/40 bg-negative/10 px-4 py-3"
        >
          <p className="text-sm font-semibold text-negative">Ce deck ne peut pas être importé</p>
          <ul className="flex list-disc flex-col gap-1 pl-4 text-xs text-ink-muted">
            {result.errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
          <p className="text-xs text-ink-faint">
            Tu peux renvoyer ces erreurs à l&apos;IA pour qu&apos;elle corrige son deck.
          </p>
        </div>
      ) : null}

      {result?.ok ? (
        <DeckPreview
          deck={result.deck}
          previous={decks.find((deck) => deck.id === result.deck.id)}
          onConfirm={() => {
            importDeck(result.deck);
            onImported();
          }}
        />
      ) : null}
    </div>
  );
}

interface DeckPreviewProps {
  deck: Deck;
  /** Version déjà importée, remplacée par celle-ci. */
  previous: Deck | undefined;
  onConfirm: () => void;
}

function DeckPreview({ deck, previous, onConfirm }: DeckPreviewProps) {
  const flashcards = deck.cards.filter((card) => card.kind === "flashcard").length;
  const mcq = deck.cards.length - flashcards;
  const diff = previous ? diffDeck(previous, deck) : null;
  const kinds = [
    flashcards > 0 ? `${flashcards} recto/verso` : null,
    mcq > 0 ? `${mcq} QCM` : null,
  ].filter((part): part is string => part !== null);

  return (
    <section
      aria-label="Deck prêt à importer"
      className="flex flex-col gap-3 rounded-card border border-accent/40 bg-accent-soft p-4"
    >
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">
          Deck valide
        </span>
        <p className="text-lg font-bold text-ink">{deck.title}</p>
        {deck.description ? <p className="text-sm text-ink-muted">{deck.description}</p> : null}
        <p className="text-xs text-ink-faint">
          {cards(deck.cards.length)} · {kinds.join(" et ")}
        </p>
      </div>

      {diff ? (
        <p className="text-xs text-ink-muted">
          Remplace ta version de « {previous?.title} » : {cards(diff.added, "ajoutée")},{" "}
          {cards(diff.removed, "retirée")}, {cards(diff.kept, "gardée")} avec ta progression.
        </p>
      ) : null}

      <button
        type="button"
        onClick={onConfirm}
        className="min-h-12 rounded-pill bg-accent text-sm font-bold text-accent-ink transition-transform active:scale-95"
      >
        Importer et l&apos;étudier
      </button>
    </section>
  );
}
