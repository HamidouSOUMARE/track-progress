"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { AddExerciseDialog } from "@/components/AddExerciseDialog";
import { Celebration, type CelebrationPayload } from "@/components/Celebration";
import {
  ImportDialog,
  type ImportMode,
  type ImportPreview,
} from "@/components/ImportDialog";
import { ImportHelpSheet } from "@/components/ImportHelpSheet";
import { LibraryView } from "@/components/LibraryView";
import { ProgramsSheet } from "@/components/ProgramsSheet";
import { SessionView } from "@/components/SessionView";
import { Stopwatch } from "@/components/Stopwatch";
import { TemplatesSheet } from "@/components/TemplatesSheet";
import { RestTimer, type TimerPeriod } from "@/components/RestTimer";
import { Toast, type ToastMessage } from "@/components/Toast";
import { UpdateSheet } from "@/components/UpdateSheet";
import { WhatsNewSheet } from "@/components/WhatsNewSheet";
import { RELEASES, unseenReleases } from "@/data/changelog";
import { downloadSnapshot, readSnapshot } from "@/lib/backup";
import { RestPreparationPanel } from "@/components/RestPreparationPanel";
import { buildRestPreparation } from "@/lib/rest-preparation";
import { RestCards } from "@/manabu/components/RestCards";
import { cardsAllowed, restPhase } from "@/manabu/rest-rules";
import { pickSnapshot, useManabuStore } from "@/manabu/store/manabu-store";
import { formatDate } from "@/lib/format";
import {
  restEncouragement,
  warmupEncouragement,
  warmupRestEncouragement,
} from "@/lib/encouragement";
import { restSeconds, targetSets } from "@/lib/session";
import { notificationsGranted } from "@/lib/rest-notifications";
import { useRestNotifications } from "@/lib/use-rest-notifications";
import { useHydrated, useTrackerStore } from "@/store/tracker-store";
import type { Exercise } from "@/lib/types";

type View = "session" | "library";

const VIEWS: { id: View; label: string }[] = [
  { id: "session", label: "Séance" },
  { id: "library", label: "Tous les suivis" },
];

export function Dashboard() {
  const exercises = useTrackerStore((state) => state.exercises);
  const trackings = useTrackerStore((state) => state.trackings);
  const programs = useTrackerStore((state) => state.programs);
  const activeProgramId = useTrackerStore((state) => state.activeProgramId);
  const replaceAll = useTrackerStore((state) => state.replaceAll);
  const mergeAll = useTrackerStore((state) => state.mergeAll);
  const undoDelete = useTrackerStore((state) => state.undoDelete);
  const lastSeenRelease = useTrackerStore((state) => state.lastSeenRelease);
  const warmupRestSeconds = useTrackerStore((state) => state.warmupRestSeconds);
  const setWarmupRestSeconds = useTrackerStore((state) => state.setWarmupRestSeconds);
  const markReleaseSeen = useTrackerStore((state) => state.markReleaseSeen);
  const restartStopwatch = useTrackerStore((state) => state.restartStopwatch);
  const restNotifications = useTrackerStore((state) => state.restNotifications);
  const setRestNotifications = useTrackerStore((state) => state.setRestNotifications);
  const hydrated = useHydrated();

  const [view, setView] = useState<View>("session");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [managingPrograms, setManagingPrograms] = useState(false);
  const [browsingTemplates, setBrowsingTemplates] = useState(false);
  const [celebration, setCelebration] = useState<CelebrationPayload | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [pendingImport, setPendingImport] = useState<ImportPreview | null>(null);
  const [rest, setRest] = useState<TimerPeriod | null>(null);
  /** Repos pour lequel les cartes ont été masquées : elles reviennent au suivant. */
  const [cardsHiddenFor, setCardsHiddenFor] = useState<number | null>(null);
  const manabuEnabled = useManabuStore((state) => state.settings.enabled);
  const [importHelp, setImportHelp] = useState<{ error: string | null } | null>(null);
  const [readingNews, setReadingNews] = useState(false);
  const [chronoOpen, setChronoOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const latestRelease = RELEASES[0];
  const hasHistory = Object.keys(trackings).length > 0 || programs.length > 0;
  const announced = readingNews
    ? RELEASES.slice(0, 1)
    : hydrated
      ? unseenReleases(RELEASES, lastSeenRelease, hasHistory)
      : [];

  // Un nouvel utilisateur n'a rien à découvrir : on note la version en cours
  // pour ne lui annoncer que les suivantes.
  useEffect(() => {
    if (hydrated && lastSeenRelease === null && !hasHistory && latestRelease) {
      markReleaseSeen(latestRelease.id);
    }
  }, [hydrated, lastSeenRelease, hasHistory, latestRelease, markReleaseSeen]);

  const selected: Exercise | null =
    exercises.find((exercise) => exercise.id === selectedId) ?? null;

  /**
   * Le repos démarre à l'enregistrement. On annonce l'exercice suivant de la
   * séance du jour quand il y en a un : c'est ce qu'on veut lire en soufflant.
   */
  const startRest = (exercise: Exercise, setNumber: number) => {
    const seconds = restSeconds(exercise);
    if (seconds <= 0) {
      return;
    }

    const target = targetSets(exercise);
    const nextSet = Math.min(setNumber + 1, target);

    setRest({
      key: Date.now(),
      kind: "rest",
      endsAt: Date.now() + seconds * 1000,
      seconds,
      message: restEncouragement(setNumber, target),
      caption: `Série ${nextSet} sur ${target} · ${exercise.name}`,
      preparation: buildRestPreparation(exercise, nextSet, trackings[exercise.id], new Date()),
    });
  };

  /**
   * Même écran que le repos, mais sans durée : on s'échauffe à son rythme et
   * rien n'est enregistré. Le repos d'après s'enchaîne dès qu'on se dit prêt.
   */
  const startWarmup = (caption: string) => {
    setRest({
      key: Date.now(),
      kind: "warmup",
      startedAt: Date.now(),
      message: warmupEncouragement(),
      caption,
    });
  };

  /** Fin d'un minuteur, écoulé ou passé : après l'échauffement vient le repos. */
  const endRest = () => {
    setRest((current) => {
      if (current?.kind !== "warmup" || warmupRestSeconds <= 0) {
        return null;
      }

      return {
        key: Date.now(),
        kind: "rest",
        endsAt: Date.now() + warmupRestSeconds * 1000,
        seconds: warmupRestSeconds,
        message: warmupRestEncouragement(),
        caption: current.caption,
        afterWarmup: true,
      };
    });
  };

  const extendRest = (seconds: number) =>
    setRest((current) =>
      current?.kind === "rest"
        ? {
            ...current,
            endsAt: current.endsAt + seconds * 1000,
            // Sans allonger la durée totale, l'anneau resterait plein.
            seconds: current.seconds + seconds,
          }
        : current,
    );

  useRestNotifications({
    rest,
    enabled: restNotifications === "on" && notificationsGranted(),
    onExtend: extendRest,
    onSkip: endRest,
  });

  /** Échauffement fini, repos géré librement : le chrono part de zéro, en grand. */
  const warmupToChrono = () => {
    setRest(null);
    restartStopwatch();
    setChronoOpen(true);
  };

  const flash = (message: string, actionLabel?: string) => {
    const key = Date.now();
    setToast({ key, message, actionLabel });
    // Une annulation mérite un peu plus de temps qu'un simple accusé de réception.
    window.setTimeout(
      () => setToast((current) => (current?.key === key ? null : current)),
      actionLabel ? 6000 : 4000,
    );
  };

  /** On lit le fichier, puis on laisse l'utilisateur choisir : fusionner ou remplacer. */
  const handleFile = async (file: File) => {
    try {
      const report = readSnapshot(await file.text());
      setPendingImport({ fileName: file.name, ...report });
    } catch (error) {
      // Un fichier refusé sans explication est une impasse : on montre le format attendu.
      setImportHelp({ error: error instanceof Error ? error.message : "Import impossible" });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleImport = (mode: ImportMode) => {
    if (!pendingImport) {
      return;
    }

    // Un fichier sans progression Manabu (exporté avant le module) n'efface pas celle de l'appareil.
    const { manabu } = pendingImport;
    if (mode === "merge") {
      mergeAll(pendingImport.snapshot);
      if (manabu) {
        useManabuStore.getState().mergeManabu(manabu);
      }
      flash("Sauvegarde fusionnée");
    } else {
      replaceAll(pendingImport.snapshot);
      if (manabu) {
        useManabuStore.getState().replaceManabu(manabu);
      }
      flash("Sauvegarde restaurée");
    }

    setPendingImport(null);
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-8 pb-24">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-ink-faint uppercase">
            <span aria-hidden="true" className="size-2 rounded-pill bg-accent" />
            Track Progress
          </span>
          <h1 className="text-2xl font-black text-ink sm:text-3xl">
            Tes charges, <span className="text-accent">en hausse</span>
          </h1>
          <p className="text-sm text-ink-muted">
            Note ta charge après chaque série et regarde la courbe monter.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadSnapshot(
                { exercises, trackings, programs, activeProgramId },
                pickSnapshot(useManabuStore.getState()),
              )
            }
            className="rounded-pill border border-line px-3 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            Exporter
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-pill border border-line px-3 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            Importer
          </button>
          <button
            type="button"
            onClick={() => setImportHelp({ error: null })}
            aria-label="Format d'import et fichier d'exemple"
            title="Format d'import et fichier d'exemple"
            className="flex size-8 items-center justify-center rounded-pill border border-line text-xs font-bold text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            ?
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                void handleFile(file);
              }
            }}
          />
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="rounded-pill bg-accent px-4 py-2 text-xs font-bold text-accent-ink transition-transform active:scale-95"
          >
            + Suivi
          </button>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="Vue"
        className="flex gap-1 self-start rounded-pill border border-line bg-surface p-1"
      >
        {VIEWS.map((option) => {
          const selectedView = option.id === view;

          return (
            <button
              key={option.id}
              role="tab"
              type="button"
              aria-selected={selectedView}
              onClick={() => setView(option.id)}
              className={`relative rounded-pill px-4 py-1.5 text-sm font-semibold transition-colors ${
                selectedView ? "text-accent-ink" : "text-ink-muted hover:text-ink"
              }`}
            >
              {selectedView ? (
                <motion.span
                  layoutId="view-switch"
                  className="absolute inset-0 rounded-pill bg-accent"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}
              <span className="relative">{option.label}</span>
            </button>
          );
        })}
      </div>

      {!hydrated ? (
        <p className="py-16 text-center text-sm text-ink-faint">Chargement de tes données…</p>
      ) : view === "session" ? (
        <SessionView
          onOpenExercise={setSelectedId}
          onManagePrograms={() => setManagingPrograms(true)}
          onBrowseTemplates={() => setBrowsingTemplates(true)}
          onWarmup={startWarmup}
          onWeekChanged={(message) => flash(message, "Annuler")}
        />
      ) : (
        <LibraryView onOpenExercise={setSelectedId} onAdd={() => setAdding(true)} />
      )}

      {latestRelease ? (
        <footer className="flex justify-center pt-6">
          <button
            type="button"
            onClick={() => setReadingNews(true)}
            className="text-xs font-semibold text-ink-faint underline-offset-4 transition-colors hover:text-accent hover:underline"
          >
            Quoi de neuf ? · {formatDate(latestRelease.date)}
          </button>
        </footer>
      ) : null}

      <UpdateSheet
        exercise={selected}
        tracking={selected ? trackings[selected.id] : undefined}
        onClose={() => setSelectedId(null)}
        onCelebrate={setCelebration}
        onUndoable={(message) => flash(message, "Annuler")}
        onRestStart={startRest}
        onRestStop={() => setRest(null)}
      />

      <AddExerciseDialog
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={(exerciseId) => {
          setAdding(false);
          setSelectedId(exerciseId);
        }}
      />

      <ProgramsSheet
        open={managingPrograms}
        onClose={() => setManagingPrograms(false)}
        onDeleted={(message) => flash(message, "Annuler")}
        onBrowseTemplates={() => {
          setManagingPrograms(false);
          setBrowsingTemplates(true);
        }}
      />

      <TemplatesSheet
        open={browsingTemplates}
        onClose={() => setBrowsingTemplates(false)}
        onAdopted={(program) => {
          setView("session");
          flash(`Programme « ${program.name} » prêt`);
        }}
      />

      <ImportHelpSheet
        open={importHelp !== null}
        error={importHelp?.error ?? null}
        onClose={() => setImportHelp(null)}
        onPickFile={() => {
          setImportHelp(null);
          fileInputRef.current?.click();
        }}
      />

      <ImportDialog
        preview={pendingImport}
        currentExercises={exercises}
        currentPrograms={programs}
        onCancel={() => setPendingImport(null)}
        onConfirm={handleImport}
      />

      <Stopwatch open={chronoOpen} onOpenChange={setChronoOpen} />

      <RestTimer
        rest={rest}
        warmupRest={warmupRestSeconds}
        onWarmupRestChange={setWarmupRestSeconds}
        onWarmupChrono={warmupToChrono}
        notifications={restNotifications}
        onNotificationsChange={setRestNotifications}
        onExtend={extendRest}
        onDismiss={endRest}
        companion={
          rest?.kind === "rest" &&
          cardsAllowed({
            restSeconds: rest.seconds,
            enabled: manabuEnabled,
            hidden: cardsHiddenFor === rest.key,
          })
            ? (remaining) =>
                restPhase(remaining) === "cards" ? (
                  <RestCards onHide={() => setCardsHiddenFor(rest.key)} />
                ) : (
                  <RestPreparationPanel preparation={rest.preparation} />
                )
            : undefined
        }
      />

      <Toast
        toast={toast}
        onAction={() => {
          undoDelete();
          setToast(null);
        }}
        onDismiss={() => setToast(null)}
      />

      <WhatsNewSheet
        releases={announced}
        onClose={() => {
          if (latestRelease) {
            markReleaseSeen(latestRelease.id);
          }
          setReadingNews(false);
        }}
      />

      <Celebration payload={celebration} onDone={() => setCelebration(null)} />
    </div>
  );
}
