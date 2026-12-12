import { describe, expect, it } from "vitest";
import { appNames } from "@/lib/app-name";

describe("appNames", () => {
  it("distingue la version de test installée sur le téléphone", () => {
    expect(appNames("preview")).toEqual({ name: "TrackProgress (test)", shortName: "TP Test" });
  });

  it("garde le nom habituel en production et en local", () => {
    expect(appNames("production").shortName).toBe("TrackProgress");
    expect(appNames(undefined).name).toBe("TrackProgress");
  });
});
