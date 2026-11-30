import { useSyncExternalStore } from "react";
import { getItem, setItem } from "./storage";

// Scripture text size in the Bible reader, chosen with the "Aa" button and
// remembered on this device. It sits on top of the phone's own text size
// (Dynamic Type), which still applies.
export const READING_SIZES = [
  { scale: 0.85, label: "Small" },
  { scale: 1, label: "Medium" },
  { scale: 1.2, label: "Large" },
] as const;
const KEY = "bible-reading-size";
let index = 1;
let loaded = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

function load() {
  if (loaded) return;
  loaded = true;
  void getItem(KEY)
    .then((saved) => {
      const n = Number(saved);
      if (saved !== null && n >= 0 && n < READING_SIZES.length && n !== index) {
        index = n;
        changed();
      }
    })
    .catch(() => {});
}

export function useReadingSize() {
  load();
  const i = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => index,
    () => index,
  );
  return READING_SIZES[i];
}

/** Small → Medium → Large → Small. */
export function nextReadingSize() {
  index = (index + 1) % READING_SIZES.length;
  changed();
  void setItem(KEY, String(index)).catch(() => {});
}
