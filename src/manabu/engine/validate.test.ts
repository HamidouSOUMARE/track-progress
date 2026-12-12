import { describe, expect, it } from "vitest";
import { MAX_CARDS, MAX_ERRORS, MAX_FIELD_LENGTH, parseDeck } from "./validate";

function validDeck(cards: unknown[] = [flashcard("r085")]) {
  return { formatVersion: 1, id: "zh-radicaux-kangxi", title: "Les 214 radicaux chinois", cards };
}

function flashcard(id: string, extra: Record<string, unknown> = {}) {
  return { id, kind: "flashcard", front: "氵", back: "eau · shuǐ", ...extra };
}

function errorsOf(input: unknown): string[] {
  const result = parseDeck(input);
  if (result.ok) {
    throw new Error("Le deck aurait dû être refusé");
  }
  return result.errors;
}

describe("parseDeck", () => {
  it("accepte un deck valide avec des flashcards et des QCM", () => {
    const result = parseDeck(
      validDeck([
        flashcard("r085", { note: "Forme latérale de 水" }),
        {
          id: "q001",
          kind: "mcq",
          question: "Que signifie 木 ?",
          choices: ["arbre", "feu", "eau", "terre"],
          answerIndex: 0,
        },
      ]),
    );

    expect(result).toEqual({
      ok: true,
      deck: {
        formatVersion: 1,
        id: "zh-radicaux-kangxi",
        title: "Les 214 radicaux chinois",
        cards: [
          { id: "r085", kind: "flashcard", front: "氵", back: "eau · shuǐ", note: "Forme latérale de 水" },
          {
            id: "q001",
            kind: "mcq",
            question: "Que signifie 木 ?",
            choices: ["arbre", "feu", "eau", "terre"],
            answerIndex: 0,
          },
        ],
      },
    });
  });

  it("nettoie les espaces autour du texte et ignore les champs facultatifs vides", () => {
    const result = parseDeck({
      ...validDeck([flashcard(" r085 ", { front: "  氵 ", note: "   " })]),
      description: "",
    });

    expect(result.ok && result.deck.cards[0]).toEqual({
      id: "r085",
      kind: "flashcard",
      front: "氵",
      back: "eau · shuǐ",
    });
    expect(result.ok && "description" in result.deck).toBe(false);
  });

  it("ne garde aucun champ inconnu", () => {
    const result = parseDeck({ ...validDeck([flashcard("a", { html: "x" })]), extra: true });

    expect(result.ok && Object.keys(result.deck)).toEqual(["formatVersion", "id", "title", "cards"]);
    expect(result.ok && Object.keys(result.deck.cards[0]!)).toEqual(["id", "kind", "front", "back"]);
  });

  it("refuse ce qui n'est pas un objet", () => {
    expect(errorsOf([])).toEqual(["Le fichier doit contenir un objet JSON décrivant un deck."]);
    expect(errorsOf(null)).toHaveLength(1);
  });

  it("refuse une version de format inconnue", () => {
    expect(errorsOf({ ...validDeck(), formatVersion: 2 })).toContain('"formatVersion" doit valoir 1.');
  });

  it("situe l'erreur sur la carte fautive", () => {
    const errors = errorsOf(validDeck([flashcard("a"), { id: "b", kind: "flashcard", front: "x" }]));

    expect(errors).toEqual(['Carte 2 : champ "back" manquant.']);
  });

  it("refuse un deck vide ou trop gros", () => {
    expect(errorsOf(validDeck([]))).toEqual(["Le deck ne contient aucune carte."]);

    const tooMany = Array.from({ length: MAX_CARDS + 1 }, (_, index) => flashcard(`c${index}`));
    expect(errorsOf(validDeck(tooMany))[0]).toMatch(/maximum est 2000/);
  });

  it("refuse les identifiants en double ou mal formés", () => {
    expect(errorsOf(validDeck([flashcard("a"), flashcard("a")]))).toEqual([
      'Carte 2 : l\'identifiant "a" est déjà utilisé.',
    ]);
    expect(errorsOf(validDeck([flashcard("a b")]))[0]).toMatch(/^Carte 1 : "id" ne doit contenir/);
  });

  it("refuse le HTML et les textes trop longs", () => {
    expect(errorsOf(validDeck([flashcard("a", { back: "<b>eau</b>" })]))).toEqual([
      'Carte 1 : champ "back" contient du HTML, seul le texte brut est accepté.',
    ]);
    expect(
      errorsOf(validDeck([flashcard("a", { back: "x".repeat(MAX_FIELD_LENGTH + 1) })]))[0],
    ).toMatch(/trop long/);
  });

  it("accepte un chevron qui n'est pas une balise", () => {
    expect(parseDeck(validDeck([flashcard("a", { back: "1 < 2" })])).ok).toBe(true);
  });

  it("retire les caractères de contrôle", () => {
    const result = parseDeck(validDeck([flashcard("a", { back: "ea\u0007u" })]));

    expect(result.ok && result.deck.cards[0]).toMatchObject({ back: "eau" });
  });

  it("vérifie les choix et la bonne réponse d'un QCM", () => {
    const mcq = (extra: Record<string, unknown>) => ({
      id: "q",
      kind: "mcq",
      question: "?",
      choices: ["a", "b"],
      answerIndex: 0,
      ...extra,
    });

    expect(errorsOf(validDeck([mcq({ choices: ["a"] })]))[0]).toMatch(/entre 2 et 6 choix/);
    expect(errorsOf(validDeck([mcq({ answerIndex: 2 })]))[0]).toMatch(/entre 0 et 1/);
    expect(errorsOf(validDeck([mcq({ answerIndex: 0.5 })]))[0]).toMatch(/nombre entier/);
    expect(errorsOf(validDeck([mcq({ choices: ["a", ""] })]))[0]).toBe(
      'Carte 1 : champ "choices[1]" vide.',
    );
  });

  it("refuse un type de carte inconnu", () => {
    expect(errorsOf(validDeck([{ id: "a", kind: "audio" }]))).toEqual([
      'Carte 1 : "kind" doit valoir "flashcard" ou "mcq".',
    ]);
  });

  it("limite le nombre d'erreurs affichées", () => {
    const broken = Array.from({ length: 50 }, (_, index) => ({ id: `c${index}`, kind: "flashcard" }));
    const errors = errorsOf(validDeck(broken));

    expect(errors).toHaveLength(MAX_ERRORS + 1);
    expect(errors.at(-1)).toMatch(/Et d'autres erreurs/);
  });
});
