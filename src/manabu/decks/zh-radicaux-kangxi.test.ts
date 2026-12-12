import { describe, expect, it } from "vitest";
import { parseDeck } from "@/manabu/engine";
import raw from "./zh-radicaux-kangxi.json";

describe("deck des 214 radicaux", () => {
  const result = parseDeck(raw);
  const cards = result.ok ? result.deck.cards : [];

  it("passe la validation du moteur", () => {
    expect(result.ok ? [] : result.errors).toEqual([]);
  });

  it("contient les 214 radicaux, numérotés de r001 à r214 dans l'ordre", () => {
    expect(cards).toHaveLength(214);
    expect(cards.map((card) => card.id)).toEqual(
      Array.from({ length: 214 }, (_, index) => `r${String(index + 1).padStart(3, "0")}`),
    );
  });

  it("montre un seul caractère au recto, différent pour chaque carte", () => {
    const fronts = cards.map((card) => (card.kind === "flashcard" ? card.front : ""));

    expect(fronts.every((front) => [...front].length === 1)).toBe(true);
    expect(new Set(fronts).size).toBe(214);
  });

  it("donne au verso un sens et un pinyin, sans deux sens identiques", () => {
    const backs = cards.map((card) => (card.kind === "flashcard" ? card.back : ""));
    const meanings = backs.map((back) => back.split(" · ")[0]);

    expect(backs.every((back) => /^[^·]+ · [a-zà-ÿāáǎēéěīíǐōóǒūúǔǖǘǚǜü]+$/.test(back))).toBe(true);
    expect(new Set(meanings).size).toBe(214);
  });

  it("garde la lecture du radical quand Unihan en propose une autre en premier", () => {
    const backOf = (id: string) => {
      const card = cards.find((item) => item.id === id);
      return card?.kind === "flashcard" ? card.back : undefined;
    };

    expect(backOf("r025")).toBe("divination · bǔ");
    expect(backOf("r051")).toBe("sec, bouclier · gān");
    expect(backOf("r168")).toBe("long · cháng");
  });
});
