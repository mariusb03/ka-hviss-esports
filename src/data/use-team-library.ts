import { useSyncExternalStore } from "react";
import { readLibraryItem, type LibraryItem } from "./team-library";

const key = "nupix.team-library.v1";
const changed = "nupix-library-changed";
const empty: readonly LibraryItem[] = [];
let raw: string | null | undefined;
let items = empty;

function subscribe(callback: () => void) {
  window.addEventListener(changed, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(changed, callback);
    window.removeEventListener("storage", callback);
  };
}

function snapshot() {
  try {
    const current = localStorage.getItem(key);
    if (current === raw) return items;
    const payload: unknown = current === null ? [] : JSON.parse(current);
    items = Array.isArray(payload)
      ? payload.flatMap((value) => {
          const item = readLibraryItem(value);
          return item ? [item] : [];
        })
      : empty;
    raw = current;
    return items;
  } catch {
    return empty;
  }
}

function commit(next: readonly LibraryItem[]) {
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(changed));
  return true;
}

export function saveLibraryItem(input: LibraryItem) {
  const item = readLibraryItem(input);
  return Boolean(item && commit([item, ...snapshot().filter((saved) => saved.id !== item.id)]));
}

export function saveSharedItem(item: LibraryItem) {
  const current = snapshot();
  const identical = current.find((saved) => JSON.stringify({ ...saved, id: item.id }) === JSON.stringify(item));
  if (identical) return identical.id;
  const copy = current.some((saved) => saved.id === item.id) ? { ...item, id: crypto.randomUUID() } : item;
  return saveLibraryItem(copy) ? copy.id : undefined;
}

export function removeLibraryItem(id: string) {
  return commit(snapshot().filter((item) => item.id !== id));
}

export function useTeamLibrary() {
  return useSyncExternalStore(subscribe, snapshot, () => empty);
}
