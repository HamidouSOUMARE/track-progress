import { DECK_FORMAT_VERSION, type Card, type Deck } from "./types";

export const MAX_CARDS = 2000;
export const MAX_FIELD_LENGTH = 500;
export const MAX_ID_LENGTH = 64;
export const MIN_CHOICES = 2;
export const MAX_CHOICES = 6;
/** Au-delà, la liste d'erreurs n'aide plus personne : on s'arrête. */
export const MAX_ERRORS = 20;

const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const HTML_TAG = /<\/?[a-z][^>]*>/i;
// Caractères de contrôle, sauf tabulation et retour à la ligne.
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export type DeckParseResult =
  | { ok: true; deck: Deck }
  | { ok: false; errors: string[] };

/**
 * Valide un deck venu de l'extérieur (fichier importé, JSON généré par une IA).
 * Rien n'est corrigé en silence : un deck invalide est refusé avec des erreurs
 * qui disent où chercher (« carte 12 : champ "back" manquant »).
 */
export function parseDeck(input: unknown): DeckParseResult {
  const errors = new ErrorList();

  if (!isRecord(input)) {
    return { ok: false, errors: ["Le fichier doit contenir un objet JSON décrivant un deck."] };
  }

  if (input.formatVersion !== DECK_FORMAT_VERSION) {
    errors.add(`"formatVersion" doit valoir ${DECK_FORMAT_VERSION}.`);
  }

  const id = readId(input.id, "Le deck", errors);
  const title = readText(input.title, "Le deck", "title", errors);
  const description = readOptionalText(input.description, "Le deck", "description", errors);
  const source = readOptionalText(input.source, "Le deck", "source", errors);

  const cards: Card[] = [];
  if (!Array.isArray(input.cards)) {
    errors.add('"cards" doit être une liste de cartes.');
  } else if (input.cards.length === 0) {
    errors.add("Le deck ne contient aucune carte.");
  } else if (input.cards.length > MAX_CARDS) {
    errors.add(`Le deck contient ${input.cards.length} cartes, le maximum est ${MAX_CARDS}.`);
  } else {
    const seen = new Set<string>();
    input.cards.forEach((raw: unknown, index: number) => {
      const card = readCard(raw, `Carte ${index + 1}`, errors);
      if (!card) {
        return;
      }
      if (seen.has(card.id)) {
        errors.add(`Carte ${index + 1} : l'identifiant "${card.id}" est déjà utilisé.`);
        return;
      }
      seen.add(card.id);
      cards.push(card);
    });
  }

  if (!errors.isEmpty() || id === null || title === null) {
    return { ok: false, errors: errors.toArray() };
  }

  const deck: Deck = { formatVersion: DECK_FORMAT_VERSION, id, title, cards };
  if (description !== undefined) {
    deck.description = description;
  }
  if (source !== undefined) {
    deck.source = source;
  }
  return { ok: true, deck };
}

function readCard(raw: unknown, label: string, errors: ErrorList): Card | null {
  if (!isRecord(raw)) {
    errors.add(`${label} : doit être un objet.`);
    return null;
  }

  const id = readId(raw.id, label, errors);
  const note = readOptionalText(raw.note, label, "note", errors);

  if (raw.kind === "flashcard") {
    const front = readText(raw.front, label, "front", errors);
    const back = readText(raw.back, label, "back", errors);
    if (id === null || front === null || back === null) {
      return null;
    }
    return withNote({ id, kind: "flashcard", front, back }, note);
  }

  if (raw.kind === "mcq") {
    const question = readText(raw.question, label, "question", errors);
    const choices = readChoices(raw.choices, label, errors);
    const answerIndex = readAnswerIndex(raw.answerIndex, choices, label, errors);
    if (id === null || question === null || choices === null || answerIndex === null) {
      return null;
    }
    return withNote({ id, kind: "mcq", question, choices, answerIndex }, note);
  }

  errors.add(`${label} : "kind" doit valoir "flashcard" ou "mcq".`);
  return null;
}

function withNote<T extends Card>(card: T, note: string | undefined): T {
  return note === undefined ? card : { ...card, note };
}

function readChoices(raw: unknown, label: string, errors: ErrorList): string[] | null {
  if (!Array.isArray(raw)) {
    errors.add(`${label} : "choices" doit être une liste.`);
    return null;
  }
  if (raw.length < MIN_CHOICES || raw.length > MAX_CHOICES) {
    errors.add(`${label} : "choices" doit contenir entre ${MIN_CHOICES} et ${MAX_CHOICES} choix.`);
    return null;
  }

  const choices: string[] = [];
  for (const [index, choice] of raw.entries()) {
    const text = readText(choice, label, `choices[${index}]`, errors);
    if (text === null) {
      return null;
    }
    choices.push(text);
  }
  return choices;
}

function readAnswerIndex(
  raw: unknown,
  choices: string[] | null,
  label: string,
  errors: ErrorList,
): number | null {
  if (typeof raw !== "number" || !Number.isInteger(raw)) {
    errors.add(`${label} : "answerIndex" doit être un nombre entier.`);
    return null;
  }
  if (choices && (raw < 0 || raw >= choices.length)) {
    errors.add(`${label} : "answerIndex" doit être compris entre 0 et ${choices.length - 1}.`);
    return null;
  }
  return raw;
}

function readId(raw: unknown, label: string, errors: ErrorList): string | null {
  if (typeof raw !== "string" || raw.trim() === "") {
    errors.add(`${label} : champ "id" manquant.`);
    return null;
  }

  const id = raw.trim();
  if (id.length > MAX_ID_LENGTH || !ID_PATTERN.test(id)) {
    errors.add(
      `${label} : "id" ne doit contenir que des lettres, chiffres, - et _ (${MAX_ID_LENGTH} caractères au plus).`,
    );
    return null;
  }
  return id;
}

function readText(raw: unknown, label: string, field: string, errors: ErrorList): string | null {
  if (typeof raw !== "string") {
    errors.add(`${label} : champ "${field}" manquant.`);
    return null;
  }

  const text = raw.replace(CONTROL_CHARS, "").trim();
  if (text === "") {
    errors.add(`${label} : champ "${field}" vide.`);
    return null;
  }
  if (text.length > MAX_FIELD_LENGTH) {
    errors.add(`${label} : champ "${field}" trop long (${MAX_FIELD_LENGTH} caractères au plus).`);
    return null;
  }
  if (HTML_TAG.test(text)) {
    errors.add(`${label} : champ "${field}" contient du HTML, seul le texte brut est accepté.`);
    return null;
  }
  return text;
}

function readOptionalText(
  raw: unknown,
  label: string,
  field: string,
  errors: ErrorList,
): string | undefined {
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) {
    return undefined;
  }
  return readText(raw, label, field, errors) ?? undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

class ErrorList {
  private readonly errors: string[] = [];
  private truncated = false;

  add(message: string): void {
    if (this.errors.length < MAX_ERRORS) {
      this.errors.push(message);
    } else {
      this.truncated = true;
    }
  }

  isEmpty(): boolean {
    return this.errors.length === 0;
  }

  toArray(): string[] {
    return this.truncated
      ? [...this.errors, `Et d'autres erreurs : corrige celles-ci puis réessaie.`]
      : [...this.errors];
  }
}
