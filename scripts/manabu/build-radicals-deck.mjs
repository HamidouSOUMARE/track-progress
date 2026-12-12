#!/usr/bin/env node
/**
 * Construit le deck des 214 radicaux Kangxi à partir des données Unicode.
 *
 *   node scripts/manabu/build-radicals-deck.mjs <CJKRadicals.txt> <Unihan_Readings.txt>
 *
 * Les deux fichiers viennent de https://www.unicode.org/Public/UCD/latest/ucd/
 * (CJKRadicals.txt, et Unihan_Readings.txt dans Unihan.zip). Ils ne sont pas
 * versionnés : seul le deck produit l'est.
 *
 * Données : Unicode Character Database, © Unicode, Inc., sous licence Unicode
 * (https://www.unicode.org/license.txt). Sens français : scripts/manabu/radicaux-fr.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const RADICAL_COUNT = 214;
const OUTPUT = new URL("../../src/manabu/decks/zh-radicaux-kangxi.json", import.meta.url);
const FRENCH = new URL("./radicaux-fr.json", import.meta.url);

const [radicalsPath, readingsPath] = process.argv.slice(2);
if (!radicalsPath || !readingsPath) {
  console.error("Usage : node build-radicals-deck.mjs <CJKRadicals.txt> <Unihan_Readings.txt>");
  process.exit(1);
}

const radicalsText = readFileSync(radicalsPath, "utf8");
const version = /^# CJKRadicals-([\d.]+)\.txt/m.exec(radicalsText)?.[1];
if (!version) {
  fail("En-tête de CJKRadicals.txt introuvable : est-ce le bon fichier ?");
}

/** Numéro → idéogramme unifié, et numéro → forme simplifiée (numéro suivi d'une seule apostrophe). */
const ideographs = new Map();
const simplified = new Map();
for (const line of radicalsText.split("\n")) {
  const match = /^(\d+)('*);\s*([0-9A-F]*);\s*([0-9A-F]+)\s*$/.exec(line);
  if (!match) {
    continue;
  }

  const [, number, primes, , unified] = match;
  const character = String.fromCodePoint(Number.parseInt(unified, 16));
  if (primes === "") {
    ideographs.set(Number(number), character);
  } else if (primes === "'") {
    simplified.set(Number(number), character);
  }
}

if (ideographs.size !== RADICAL_COUNT) {
  fail(`${ideographs.size} radicaux trouvés au lieu de ${RADICAL_COUNT}.`);
}

/** Idéogramme → première lecture en mandarin. */
const wanted = new Set(ideographs.values());
const pinyin = new Map();
for (const line of readFileSync(readingsPath, "utf8").split("\n")) {
  const match = /^U\+([0-9A-F]+)\tkMandarin\t(.+)$/.exec(line);
  if (!match) {
    continue;
  }

  const character = String.fromCodePoint(Number.parseInt(match[1], 16));
  if (wanted.has(character)) {
    pinyin.set(character, match[2].trim().split(/\s+/)[0]);
  }
}

const french = new Map(
  JSON.parse(readFileSync(FRENCH, "utf8")).radicaux.map(([number, meaning, variants, reading]) => [
    number,
    { meaning, variants, reading },
  ]),
);

const cards = [];
for (let number = 1; number <= RADICAL_COUNT; number += 1) {
  const character = ideographs.get(number);
  const fr = french.get(number);
  const reading = fr?.reading || pinyin.get(character);
  if (!reading) {
    fail(`Radical ${number} (${character}) : aucune lecture kMandarin.`);
  }
  if (!fr?.meaning) {
    fail(`Radical ${number} (${character}) : sens français manquant.`);
  }

  const notes = [`Radical ${number}`];
  if (fr.variants) {
    notes.push(`variante : ${fr.variants}`);
  }
  if (simplified.has(number)) {
    notes.push(`forme simplifiée : ${simplified.get(number)}`);
  }

  cards.push({
    id: `r${String(number).padStart(3, "0")}`,
    kind: "flashcard",
    front: character,
    back: `${fr.meaning} · ${reading}`,
    note: notes.join(" · "),
  });
}

const deck = {
  formatVersion: 1,
  id: "zh-radicaux-kangxi",
  title: "Les 214 radicaux chinois",
  description:
    "Les 214 radicaux du dictionnaire Kangxi, briques de base des caractères chinois. Recto : le radical ; verso : son sens et son pinyin.",
  source: `Unicode ${version} : CJKRadicals.txt et Unihan (kMandarin), © Unicode, Inc., licence Unicode. Sens français rédigés pour Manabu.`,
  cards,
};

writeFileSync(OUTPUT, `${JSON.stringify(deck, null, 2)}\n`);
console.log(`${cards.length} cartes écrites dans ${fileURLToPath(OUTPUT)}`);

function fail(message) {
  console.error(message);
  process.exit(1);
}
