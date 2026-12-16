import { useState } from "react";

// Keep cosmetic preferences usable in browsers with storage disabled.
export function usePreference<T>(key: string, fallback: T, accept: (value: unknown) => value is T) {
  const [value, set] = useState<T>(() => {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
      if (accept(parsed)) return parsed;
    } catch {
      /* unavailable */
    }
    return fallback;
  });
  function save(next: T) {
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* session only */
    }
  }
  return [value, save] as const;
}
export const isFlag = (value: unknown): value is boolean => typeof value === "boolean";
