import { useCallback, useEffect, useState } from "react";
import * as storage from "./storage";

// EXPLORATION (branch explore/adaptive, not for main).
// "Make it yours": what a person changes by touching the thing itself.
// Everything here stays on the device; nothing is sent to the server.

export const SHORTCUTS = ["pray", "candle", "stories", "unburden", "bible", "gather"] as const;
export type Shortcut = (typeof SHORTCUTS)[number];

export type Adaptive = {
  /** 0 is full daylight, 1 is candlelight; null follows the time of day. */
  light: number | null;
  /** Whether the season line (Advent, the day's word) sits on the Home card. */
  seasonLine: boolean;
  /** The round shortcuts on the Home card, in order. */
  shortcuts: Shortcut[];
  /** Whether the "Explore the church" line shows. */
  exploreLine: boolean;
};

export const DEFAULTS: Adaptive = { light: null, seasonLine: true, shortcuts: ["pray", "candle"], exploreLine: true };
const KEY = "explore.adaptive.v1";

function clean(value: unknown): Adaptive {
  const v = (value ?? {}) as Partial<Adaptive>;
  return {
    light: typeof v.light === "number" && v.light >= 0 && v.light <= 1 ? v.light : null,
    seasonLine: v.seasonLine !== false,
    shortcuts: Array.isArray(v.shortcuts)
      ? SHORTCUTS.filter((s) => v.shortcuts!.includes(s)).sort((a, b) => v.shortcuts!.indexOf(a) - v.shortcuts!.indexOf(b))
      : DEFAULTS.shortcuts,
    exploreLine: v.exploreLine !== false,
  };
}

export function useAdaptive() {
  const [value, setValue] = useState<Adaptive>(DEFAULTS);
  useEffect(() => {
    let alive = true;
    void Promise.resolve(storage.getItem(KEY))
      .then((raw) => {
        if (alive && raw) setValue(clean(JSON.parse(raw)));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const change = useCallback((patch: Partial<Adaptive>) => {
    setValue((old) => {
      const next = clean({ ...old, ...patch });
      void Promise.resolve(storage.setItem(KEY, JSON.stringify(next))).catch(() => {});
      return next;
    });
  }, []);
  return [value, change] as const;
}
