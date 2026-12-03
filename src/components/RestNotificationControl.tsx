"use client";

import { useState } from "react";
import {
  notificationsSupported,
  type RestNotificationSetting,
} from "@/lib/rest-notifications";

interface RestNotificationControlProps {
  setting: RestNotificationSetting;
  onChange: (setting: "on" | "off") => void;
}

type Permission = NotificationPermission | "unsupported";

function BellIcon({ muted }: { muted: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z" />
      <path d="M10.3 20a1.9 1.9 0 0 0 3.4 0" />
      {muted ? <path d="M3 3l18 18" /> : null}
    </svg>
  );
}

/**
 * Proposé au premier repos, là où il prend tout son sens : « préviens-moi quand
 * c'est fini ». Ensuite, une pastille discrète suffit pour couper ou rallumer.
 */
export function RestNotificationControl({ setting, onChange }: RestNotificationControlProps) {
  const [permission, setPermission] = useState<Permission>(() =>
    notificationsSupported() ? Notification.permission : "unsupported",
  );
  const [showHint, setShowHint] = useState(false);

  if (permission === "unsupported") {
    return null;
  }

  const enable = async () => {
    let granted = permission === "granted";

    if (permission === "default") {
      try {
        const answer = await Notification.requestPermission();
        setPermission(answer);
        granted = answer === "granted";
      } catch {
        granted = false;
      }
    }

    onChange(granted ? "on" : "off");
    setShowHint(!granted);
  };

  if (setting === null && permission !== "denied") {
    return (
      <div className="absolute inset-x-4 bottom-6 mx-auto flex max-w-sm flex-col gap-3 rounded-card border border-line bg-surface-raised p-4 shadow-lift">
        <p className="flex items-start gap-3 text-sm text-ink">
          <span className="mt-0.5 text-accent">
            <BellIcon muted={false} />
          </span>
          Te prévenir quand le repos est fini, même téléphone verrouillé ?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => onChange("off")}
            className="rounded-pill px-3.5 py-1.5 text-xs font-semibold text-ink-muted transition-colors hover:text-ink"
          >
            Plus tard
          </button>
          <button
            type="button"
            onClick={() => void enable()}
            className="rounded-pill bg-accent px-4 py-1.5 text-xs font-bold text-accent-ink transition-transform active:scale-95"
          >
            Activer
          </button>
        </div>
      </div>
    );
  }

  const active = setting === "on" && permission === "granted";
  const blocked = permission === "denied";

  return (
    <div className="absolute top-5 right-5 flex flex-col items-end gap-2">
      <button
        type="button"
        aria-pressed={active}
        onClick={() => {
          if (blocked) {
            setShowHint((value) => !value);
          } else if (active) {
            onChange("off");
          } else {
            void enable();
          }
        }}
        className={`flex items-center gap-2 rounded-pill border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
          active
            ? "border-accent/40 text-accent"
            : "border-line text-ink-muted hover:text-ink"
        }`}
      >
        <BellIcon muted={!active} />
        {active ? "Alerte activée" : blocked ? "Alerte bloquée" : "Alerte coupée"}
      </button>
      {showHint && permission !== "granted" ? (
        <p className="max-w-56 text-right text-xs text-ink-faint">
          Les notifications sont bloquées : autorise-les dans les réglages du site, puis
          réessaie.
        </p>
      ) : null}
    </div>
  );
}
