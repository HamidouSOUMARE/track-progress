import { describe, expect, it } from "vitest";
import {
  IDLE_STOPWATCH,
  elapsedMs,
  isIdle,
  isRunning,
  pause,
  restart,
  resume,
} from "@/lib/stopwatch";

describe("chrono", () => {
  it("compte depuis son départ", () => {
    const running = resume(IDLE_STOPWATCH, 1_000);

    expect(isRunning(running)).toBe(true);
    expect(elapsedMs(running, 6_000)).toBe(5_000);
  });

  it("cumule le temps à travers une pause", () => {
    const paused = pause(resume(IDLE_STOPWATCH, 0), 4_000);

    expect(isRunning(paused)).toBe(false);
    expect(elapsedMs(paused, 60_000)).toBe(4_000);
    expect(elapsedMs(resume(paused, 10_000), 13_000)).toBe(7_000);
  });

  it("repart de zéro en restant en marche", () => {
    const fresh = restart(20_000);

    expect(isRunning(fresh)).toBe(true);
    expect(elapsedMs(fresh, 21_000)).toBe(1_000);
  });

  it("ne relance pas un chrono déjà en marche", () => {
    const running = resume(IDLE_STOPWATCH, 0);
    expect(resume(running, 5_000)).toBe(running);
  });

  it("n'est au repos qu'avant tout comptage", () => {
    expect(isIdle(IDLE_STOPWATCH)).toBe(true);
    expect(isIdle(pause(resume(IDLE_STOPWATCH, 0), 1_000))).toBe(false);
  });
});
