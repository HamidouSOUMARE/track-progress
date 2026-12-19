import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DEFAULT_DECK_ID } from "@/manabu/decks";
import { DECK_FORMAT_VERSION, emptySnapshot, introduce, type Deck } from "@/manabu/engine";
import { useManabuStore } from "@/manabu/store/manabu-store";
import { useRestSession } from "@/manabu/store/session-store";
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
  useRestSession.setState({ day: null, bonusNew: 0, practicing: false, practiced: [] });
});

/** Retourne la carte affichée et répond. */
function answer(knew: boolean) {
  fireEvent.click(screen.getByRole("button", { name: /voir la réponse/i }));
  fireEvent.click(screen.getByRole("button", { name: knew ? /je savais/i : /à revoir/i }));
}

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

    // Une nouvelle carte doit être réussie deux fois avant de quitter la boîte 1.
    expect(store().progress[DEFAULT_DECK_ID]?.r001).toMatchObject({ box: 1, learningStep: 1 });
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

  it("annonce le retour d'une carte en apprentissage, puis la remontre après l'écart", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 12, 10, 0, 0));
    store().setNewPerDay(1);
    render(<RestCards onHide={() => {}} />);

    answer(true);

    expect(screen.getByText(/programme du jour fait/i)).toBeTruthy();
    expect(screen.getByText(/reviennent dans 2 min/i)).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(2 * 60 * 1000);
    });

    expect(screen.getByText("一")).toBeTruthy();
    answer(true);
    expect(store().progress[DEFAULT_DECK_ID]?.r001?.box).toBe(2);
  });

  it("garde la carte affichée quand une carte en apprentissage redevient disponible", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 12, 10, 0, 0));
    render(<RestCards onHide={() => {}} />);

    answer(true);
    answer(true);
    expect(screen.getByText("丶")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /voir la réponse/i }));

    // 一 redevient disponible pendant qu'on réfléchit sur 丶 : rien ne bouge.
    act(() => {
      vi.advanceTimersByTime(3 * 60 * 1000);
    });

    expect(screen.getByText("丶")).toBeTruthy();
    expect(screen.getByRole("button", { name: /je savais/i })).toBeTruthy();

    // Elle passe juste après la réponse.
    fireEvent.click(screen.getByRole("button", { name: /je savais/i }));
    expect(screen.getByText("一")).toBeTruthy();
  });

  it("propose de nouvelles cartes une fois le programme du jour fait", () => {
    store().setNewPerDay(1);
    render(<RestCards onHide={() => {}} />);
    answer(true);

    fireEvent.click(screen.getByRole("button", { name: /5 nouvelles cartes/i }));

    expect(screen.getByText("丨")).toBeTruthy();
    expect(screen.getByText(/nouvelle carte/i)).toBeTruthy();
  });

  it("propose une révision libre qui ne déplace pas les cartes", () => {
    store().setNewPerDay(1);
    render(<RestCards onHide={() => {}} />);
    answer(true);
    const before = store().progress[DEFAULT_DECK_ID]?.r001;

    fireEvent.click(screen.getByRole("button", { name: /révision libre/i }));

    expect(screen.getByText("一")).toBeTruthy();
    expect(screen.getByText(/révision libre/i)).toBeTruthy();
    answer(false);
    expect(store().progress[DEFAULT_DECK_ID]?.r001).toEqual(before);
    expect(store().reviews).toHaveLength(1);
  });

  it("fait tourner la révision libre sur toutes les cartes vues, sans boucler", () => {
    store().setNewPerDay(3);
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 12, 10, 0, 0));
    render(<RestCards onHide={() => {}} />);
    answer(true);
    answer(true);
    answer(true);

    fireEvent.click(screen.getByRole("button", { name: /révision libre/i }));
    const shown: string[] = [];
    for (let index = 0; index < 7; index += 1) {
      shown.push(screen.getByText(/^[一丨丶]$/).textContent ?? "");
      answer(true);
    }

    expect(new Set(shown.slice(0, 3))).toEqual(new Set(["一", "丨", "丶"]));
    expect(new Set(shown.slice(3, 6))).toEqual(new Set(["一", "丨", "丶"]));
    expect(shown.every((card, index) => card !== shown[index - 1])).toBe(true);
  });

  it("ne propose pas de nouvelles cartes quand le deck est entièrement vu", () => {
    useManabuStore.setState({
      ...emptySnapshot("quiz"),
      decks: [quiz],
      progress: { quiz: { q1: { ...introduce("quiz", "q1", "2026-01-01"), box: 3, dueOn: "2099-01-01" } } },
    });
    render(<RestCards onHide={() => {}} />);

    expect(screen.queryByRole("button", { name: /nouvelles cartes/i })).toBeNull();
    expect(screen.getByRole("button", { name: /révision libre/i })).toBeTruthy();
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
