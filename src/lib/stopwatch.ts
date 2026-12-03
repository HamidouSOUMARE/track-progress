/**
 * Chrono libre : on gère son repos comme on veut. Il s'adosse à un instant de
 * départ plutôt qu'à un compteur, pour survivre à l'écran éteint et au
 * rechargement de la page.
 */
export interface StopwatchState {
  /** Instant de la dernière reprise, `null` à l'arrêt. */
  startedAt: number | null;
  /** Temps cumulé avant la dernière reprise, en millisecondes. */
  elapsedMs: number;
}

export const IDLE_STOPWATCH: StopwatchState = { startedAt: null, elapsedMs: 0 };

export function isRunning(state: StopwatchState): boolean {
  return state.startedAt !== null;
}

export function elapsedMs(state: StopwatchState, now = Date.now()): number {
  return state.elapsedMs + (state.startedAt === null ? 0 : Math.max(0, now - state.startedAt));
}

/** Rien n'a encore été compté : la pastille reste discrète. */
export function isIdle(state: StopwatchState): boolean {
  return state.startedAt === null && state.elapsedMs === 0;
}

export function resume(state: StopwatchState, now = Date.now()): StopwatchState {
  return state.startedAt === null ? { ...state, startedAt: now } : state;
}

export function pause(state: StopwatchState, now = Date.now()): StopwatchState {
  return state.startedAt === null
    ? state
    : { startedAt: null, elapsedMs: elapsedMs(state, now) };
}

/** Repartir de zéro, en marche : le geste qu'on répète entre deux séries. */
export function restart(now = Date.now()): StopwatchState {
  return { startedAt: now, elapsedMs: 0 };
}
