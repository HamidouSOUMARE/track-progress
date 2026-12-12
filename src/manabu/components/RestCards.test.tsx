import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DEFAULT_DECK_ID } from "@/manabu/decks";
import { DECK_FORMAT_VERSION, emptySnapshot, type Deck } from "@/manabu/engine";
import { useManabuStore } from "@/manabu/store/manabu-store";
import { RestCards } from "./RestCards";

const quiz: Deck = {
  formatVersion: DECK_FORMAT_VERSION,
  id: "quiz",
  title: "Quiz",
  cards: [
    { id: "q1", kind: "mcq", question: "Capitale de l'Australie ?", choices: ["Sydney", "Canberra"], answerIndex: 1 },
  ],
};

const store = () => useManabuStore.getState();

beforeEach(() => {
  localStorage.clear();
  useManabuStore.setState(emptySnapshot(DEFAULT_DECK_ID));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("RestCards", () => {
  it("montre le premier radical, puis sa réponse une fois la carte retournée", () => {
    render(<RestCards onHide={() => {}} />);

    expect(screen.getByText("一")).toBeTruthy();
    expect(screen.getByText(/nouvelle carte/i)).toBeTruthy();
    expect(screen.queryByText(/un · yī/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /voir la réponse/i }));

    expect(screen.getByText("un · yī")).toBeTruthy();
    expect(screen.getByText(/radical 1/i)).toBeTruthy();
  });

  it("enregistre la réponse et passe à la carte suivante", () => {
    render(<RestCards onHide={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: /voir la réponse/i }));
    fireEvent.click(screen.getByRole("button", { name: /je savais/i }));

    expect(store().progress[DEFAULT_DECK_ID]?.r001?.box).toBe(2);
    expect(store().reviews).toHaveLength(1);
    expect(screen.getByText("丨")).toBeTruthy();
    // La carte suivante repart d'un recto caché.
    expect(screen.getByRole("button", { name: /voir la réponse/i })).toBeTruthy();
  });

  it("une carte ratée revient plus tard dans le même repos, pas aussitôt", () => {
    render(<RestCards onHide={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: /voir la réponse/i }));
    fireEvent.click(screen.getByRole("button", { name: /à revoir/i }));

    expect(store().progress[DEFAULT_DECK_ID]?.r001?.box).toBe(1);
    expect(screen.getByText("丨")).toBeTruthy();
  });

  it("masque les cartes pour ce repos", () => {
    const onHide = vi.fn();
    render(<RestCards onHide={onHide} />);

    fireEvent.click(screen.getByRole("button", { name: /masquer/i }));

    expect(onHide).toHaveBeenCalledOnce();
  });

  it("dit quand il n'y a plus rien à réviser aujourd'hui", () => {
    store().setNewPerDay(1);
    render(<RestCards onHide={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: /voir la réponse/i }));
    fireEvent.click(screen.getByRole("button", { name: /je savais/i }));

    expect(screen.getByText(/rien à réviser pour l'instant/i)).toBeTruthy();
  });

  it("montre si le choix d'un QCM est le bon, puis l'enregistre", () => {
    vi.useFakeTimers();
    useManabuStore.setState({ ...emptySnapshot("quiz"), decks: [quiz] });
    render(<RestCards onHide={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "Sydney" }));

    expect(screen.getByText(/pas cette fois/i)).toBeTruthy();
    expect(store().reviews).toHaveLength(0);

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(store().reviews).toEqual([expect.objectContaining({ cardId: "q1", correct: false })]);
  });

  it("compte une seule fois un QCM répondu juste avant la fin du repos", () => {
    vi.useFakeTimers();
    useManabuStore.setState({ ...emptySnapshot("quiz"), decks: [quiz] });
    const { unmount } = render(<RestCards onHide={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "Canberra" }));
    unmount();
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(store().reviews).toEqual([expect.objectContaining({ cardId: "q1", correct: true })]);
  });
});
