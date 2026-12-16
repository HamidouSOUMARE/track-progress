import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { DEFAULT_DECK_ID } from "@/manabu/decks";
import { emptySnapshot, introduce, type CardProgress } from "@/manabu/engine";
import { useManabuStore } from "@/manabu/store/manabu-store";
import { ManabuSummaryCard } from "./ManabuSummaryCard";

const store = () => useManabuStore.getState();

/** 22 radicaux appris (boîte 2 et plus), dont 1 maîtrisé, et 3 en apprentissage. */
function seedProgress() {
  const cards: Record<string, CardProgress> = {};
  for (let index = 1; index <= 25; index += 1) {
    const id = `r${String(index).padStart(3, "0")}`;
    const box = index <= 3 ? 1 : index === 25 ? 5 : 2;
    cards[id] = {
      ...introduce(DEFAULT_DECK_ID, id, "2026-12-01"),
      box,
      mastered: index === 25,
      dueOn: "2099-01-01",
    };
  }
  useManabuStore.setState({ progress: { [DEFAULT_DECK_ID]: cards } });
}

beforeEach(() => {
  localStorage.clear();
  useManabuStore.setState(emptySnapshot(DEFAULT_DECK_ID));
});

afterEach(cleanup);

describe("ManabuSummaryCard", () => {
  it("montre le paquet en cours et invite à apprendre avant la première révision", () => {
    render(<ManabuSummaryCard />);

    expect(screen.getByText("Paquet 1 · 0 / 20")).toBeTruthy();
    expect(screen.getByText(/0 cartes apprises sur 214/)).toBeTruthy();
  });

  it("fait le bilan des repos du jour", () => {
    seedProgress();
    store().review({ deckId: DEFAULT_DECK_ID, cardId: "r001", correct: true, durationMs: 90_000, now: new Date() });
    render(<ManabuSummaryCard />);

    expect(screen.getByText("Paquet 2 · 2 / 20")).toBeTruthy();
    expect(screen.getByText(/aujourd'hui pendant tes repos : 1 révision, 1 min/i)).toBeTruthy();
  });
});

describe("ManabuSheet", () => {
  function openSheet() {
    render(<ManabuSummaryCard />);
    fireEvent.click(screen.getByRole("button", { name: /manabu/i }));
    return screen.getByRole("dialog", { name: "Manabu" });
  }

  it("détaille l'avancement, les boîtes et le temps passé", () => {
    seedProgress();
    const sheet = openSheet();

    expect(within(sheet).getByText(/cartes\s+apprises sur 214/i).textContent).toMatch(
      /22 cartes apprises sur 214 · 1 maîtrisée/,
    );
    const boxes = within(sheet).getByRole("region", { name: /cartes par boîte/i });
    expect(boxes.textContent).toMatch(/Boîte 1en apprentissage3/);
    expect(boxes.textContent).toMatch(/Boîte 2chaque jour21/);
    expect(boxes.textContent).toMatch(/189 cartes pas encore découvertes/);
  });

  it("désactive Manabu et règle le nombre de nouvelles cartes par jour", () => {
    const sheet = openSheet();

    fireEvent.click(within(sheet).getByRole("switch", { name: /cartes pendant les repos/i }));
    fireEvent.click(within(sheet).getByRole("button", { name: "15" }));

    expect(store().settings).toEqual({ enabled: false, newPerDay: 15 });
    expect(within(sheet).getByRole("button", { name: "15" }).getAttribute("aria-pressed")).toBe("true");
  });
});
