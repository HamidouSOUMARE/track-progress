import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { DECK_FORMAT_VERSION, emptySnapshot, introduce } from "@/manabu/engine";
import { ImportDialog, type ImportPreview } from "./ImportDialog";

afterEach(cleanup);

function preview(manabu: ImportPreview["manabu"]): ImportPreview {
  return {
    fileName: "sauvegarde.json",
    snapshot: { exercises: [], trackings: {}, programs: [], activeProgramId: null },
    remappedGroups: [],
    manabu,
  };
}

function renderDialog(manabu: ImportPreview["manabu"]) {
  render(
    <ImportDialog
      preview={preview(manabu)}
      currentExercises={[]}
      currentPrograms={[]}
      onCancel={() => {}}
      onConfirm={() => {}}
    />,
  );
  return screen.getByRole("dialog", { name: /importer une sauvegarde/i });
}

describe("ImportDialog", () => {
  it("signale la progression Manabu contenue dans la sauvegarde", () => {
    const dialog = renderDialog({
      ...emptySnapshot("zh-radicaux-kangxi"),
      decks: [
        {
          formatVersion: DECK_FORMAT_VERSION,
          id: "capitales",
          title: "Capitales",
          cards: [{ id: "c1", kind: "flashcard", front: "France", back: "Paris" }],
        },
      ],
      progress: {
        "zh-radicaux-kangxi": { r001: introduce("zh-radicaux-kangxi", "r001", "2026-12-12") },
        capitales: { c1: introduce("capitales", "c1", "2026-12-12") },
      },
    });

    expect(dialog.textContent).toMatch(/progression Manabu : 2 cartes vues et 1 deck importé/);
  });

  it("n'en parle pas quand la sauvegarde date d'avant Manabu", () => {
    const dialog = renderDialog(null);

    expect(dialog.textContent).not.toMatch(/Manabu/);
  });
});
