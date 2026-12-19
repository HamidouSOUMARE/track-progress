import {
  DECK_FORMAT_VERSION,
  MAX_CARDS,
  MAX_CHOICES,
  MAX_FIELD_LENGTH,
  MIN_CHOICES,
  type Deck,
} from "@/manabu/engine";

/** Deck d'exemple : montre les deux types de cartes et tous les champs. */
export const EXAMPLE_DECK: Deck = {
  formatVersion: DECK_FORMAT_VERSION,
  id: "capitales-europe",
  title: "Capitales d'Europe",
  description: "Les capitales des pays d'Europe, des plus connues aux plus rares.",
  source: "Liste des pays d'Europe (ONU)",
  cards: [
    { id: "c001", kind: "flashcard", front: "France", back: "Paris" },
    {
      id: "c002",
      kind: "flashcard",
      front: "Portugal",
      back: "Lisbonne",
      note: "Sur l'estuaire du Tage.",
    },
    {
      id: "c003",
      kind: "mcq",
      question: "Quelle est la capitale de la Suisse ?",
      choices: ["Zurich", "Genève", "Berne", "Bâle"],
      answerIndex: 2,
      note: "Berne est la « ville fédérale », Zurich la plus grande ville.",
    },
  ],
};

export function exampleDeckJson(): string {
  return JSON.stringify(EXAMPLE_DECK, null, 2);
}

/** Sujet proposé quand l'utilisateur n'en a pas encore saisi. */
export const TOPIC_PLACEHOLDER = "[ton sujet, par exemple : les 50 kanji les plus courants]";

/**
 * Prompt à coller dans une IA (ChatGPT, Claude…) pour obtenir un deck au bon
 * format. Les limites citées sont celles de la validation : un deck qui les
 * respecte passe l'import.
 */
export function deckPrompt(topic: string): string {
  const subject = topic.trim() === "" ? TOPIC_PLACEHOLDER : topic.trim();

  return `Crée un deck de révision sur : ${subject}.

Les cartes seront révisées sur téléphone, pendant les repos de 1 à 3 minutes entre deux séries de musculation, avec une méthode de répétition espacée (boîtes de Leitner). Chaque carte doit donc se lire et se répondre en quelques secondes.

Réponds uniquement avec un objet JSON valide, sans aucun texte avant ou après, sur ce modèle :

${exampleDeckJson()}

Règles :
- "formatVersion" vaut ${DECK_FORMAT_VERSION}.
- "id" du deck : court, en minuscules, avec seulement des lettres sans accent, des chiffres, - et _ (par exemple "kanji-n5").
- Chaque carte a un "id" unique dans le deck, avec les mêmes caractères : "c001", "c002", etc.
- "kind" vaut "flashcard" (recto "front", verso "back") ou "mcq" (une "question", ${MIN_CHOICES} à ${MAX_CHOICES} "choices", et "answerIndex" : la position de la bonne réponse, en comptant à partir de 0).
- Le recto tient en quelques mots ; le verso donne la réponse, sans explication longue.
- "note" est facultative : un moyen mnémotechnique ou une précision utile, en une phrase.
- "description" et "source" sont facultatives ; indique la référence utilisée si tu en as une.
- Texte brut uniquement : ni HTML, ni Markdown, ${MAX_FIELD_LENGTH} caractères au plus par champ.
- Les cartes sont apprises dans l'ordre de la liste : commence par les plus simples et les plus utiles.
- Entre 20 et 200 cartes (${MAX_CARDS} au plus), sans doublon.
- Vérifie chaque réponse : une carte fausse s'apprend aussi bien qu'une carte juste.`;
}
