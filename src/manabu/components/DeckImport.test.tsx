import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { DEFAULT_DECK_ID } from "@/manabu/decks";
import { deckPrompt, exampleDeckJson } from "@/manabu/deck-prompt";
import { DECK_FORMAT_VERSION, emptySnapshot, introduce, type Deck } from "@/manabu/engine";
import { useManabuStore } from "@/manabu/store/manabu-store";
import { ManabuSummaryCard } from "./ManabuSummaryCard";

const store = () => useManabuStore.getState();

const capitales: Deck = {
  formatVersion: DECK_FORMAT_VERSION,
  id: "capitales",
  title: "Capitales",
  cards: [
    { id: "c1", kind: "flashcard", front: "France", back: "Paris" },
    { id: "c2", kind: "flashcard", front: "Italie", back: "Rome" },
  ],
};

beforeEach(() => {
  localStorage.clear();
  useManabuStore.setState(emptySnapshot(DEFAULT_DECK_ID));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Ouvre la feuille Manabu puis la vue d'import. */
function openImport() {
  render(<ManabuSummaryCard />);
  fireEvent.click(screen.getByRole("button", { name: /manabu/i }));
  const sheet = screen.getByRole("dialog", { name: "Manabu" });
  fireEvent.click(within(sheet).getByRole("button", { name: /importer un deck/i }));
  return sheet;
}

function paste(sheet: HTMLElement, text: string) {
  fireEvent.change(within(sheet).getByLabelText(/json du deck/i), { target: { value: text } });
  fireEvent.click(within(sheet).getByRole("button", { name: /vérifier le deck/i }));
}

describe("import d'un deck", () => {
  it("vérifie le JSON collé, montre le deck, puis l'importe et l'active", () => {
    const sheet = openImport();

    paste(sheet, exampleDeckJson());

    const preview = within(sheet).getByRole("region", { name: /deck prêt à importer/i });
    expect(preview.textContent).toMatch(/Capitales d'Europe/);
    expect(preview.textContent).toMatch(/3 cartes · 2 recto\/verso et 1 QCM/);
    expect(store().decks).toEqual([]);

    fireEvent.click(within(preview).getByRole("button", { name: /importer et l'étudier/i }));

    expect(store().activeDeckId).toBe("capitales-europe");
    // Retour à la feuille, sur le nouveau deck.
    expect(within(sheet).getByRole("heading", { name: "Capitales d'Europe" })).toBeTruthy();
    expect(within(sheet).getByRole("button", { name: /^capitales d'europe/i }).getAttribute("aria-pressed")).toBe("true");
  });

  it("liste les erreurs d'un deck invalide sans rien enregistrer", () => {
    const sheet = openImport();

    paste(sheet, JSON.stringify({ ...capitales, cards: [{ id: "c1", kind: "flashcard", front: "France" }] }));

    const alert = within(sheet).getByRole("alert");
    expect(alert.textContent).toMatch(/Carte 1 : champ "back" manquant/);
    expect(store().decks).toEqual([]);
  });

  it("annonce ce que change une nouvelle version d'un deck déjà importé", () => {
    useManabuStore.setState({ decks: [capitales] });
    const sheet = openImport();

    paste(
      sheet,
      JSON.stringify({
        ...capitales,
        cards: [capitales.cards[0], { id: "c3", kind: "flashcard", front: "Espagne", back: "Madrid" }],
      }),
    );

    expect(within(sheet).getByRole("region", { name: /deck prêt/i }).textContent).toMatch(
      /1 carte ajoutée, 1 carte retirée, 1 carte gardée avec ta progression/,
    );
  });

  it("copie le prompt avec le sujet saisi", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const sheet = openImport();

    fireEvent.change(within(sheet).getByLabelText(/sujet du deck/i), {
      target: { value: "les verbes irréguliers anglais" },
    });
    fireEvent.click(within(sheet).getByRole("button", { name: /copier le prompt/i }));

    expect(writeText).toHaveBeenCalledWith(deckPrompt("les verbes irréguliers anglais"));
    expect(await within(sheet).findByText(/prompt copié/i)).toBeTruthy();
  });

  it("explique quoi faire quand la copie est refusée", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("refusé"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const sheet = openImport();

    fireEvent.click(within(sheet).getByRole("button", { name: /copier le prompt/i }));

    expect(await within(sheet).findByText(/copie impossible/i)).toBeTruthy();
  });

  it("lit un fichier choisi", async () => {
    const sheet = openImport();
    const input = within(sheet).getByLabelText<HTMLInputElement>(/fichier du deck/i);
    const file = new File([JSON.stringify(capitales)], "capitales.json", { type: "application/json" });
    Object.defineProperty(input, "files", { value: [file] });

    fireEvent.change(input);

    expect(await within(sheet).findByRole("region", { name: /deck prêt/i })).toBeTruthy();
  });
});

describe("liste des decks", () => {
  it("change de deck pour les repos", () => {
    useManabuStore.setState({ decks: [capitales] });
    render(<ManabuSummaryCard />);
    fireEvent.click(screen.getByRole("button", { name: /manabu/i }));
    const sheet = screen.getByRole("dialog", { name: "Manabu" });

    fireEvent.click(within(sheet).getByRole("button", { name: /^capitales/i }));

    expect(store().activeDeckId).toBe("capitales");
  });

  it("retire un deck importé après confirmation, en gardant sa progression", () => {
    useManabuStore.setState({
      activeDeckId: "capitales",
      decks: [capitales],
      progress: { capitales: { c1: introduce("capitales", "c1", "2026-12-12") } },
    });
    render(<ManabuSummaryCard />);
    fireEvent.click(screen.getByRole("button", { name: /manabu/i }));
    const sheet = screen.getByRole("dialog", { name: "Manabu" });

    fireEvent.click(within(sheet).getByRole("button", { name: /retirer capitales/i }));
    expect(store().decks).toHaveLength(1);
    fireEvent.click(within(sheet).getByRole("button", { name: /^retirer$/i }));

    expect(store().decks).toEqual([]);
    expect(store().activeDeckId).toBe(DEFAULT_DECK_ID);
    expect(store().progress.capitales?.c1).toBeDefined();
  });

  it("ne propose pas de retirer un deck livré avec l'app", () => {
    render(<ManabuSummaryCard />);
    fireEvent.click(screen.getByRole("button", { name: /manabu/i }));
    const sheet = screen.getByRole("dialog", { name: "Manabu" });

    expect(within(sheet).queryByRole("button", { name: /retirer/i })).toBeNull();
  });
});
