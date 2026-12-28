import { useState } from "react";
import { FireIcon, SmileyWinkIcon, CrownIcon, HandsClappingIcon, LightningIcon } from "@phosphor-icons/react";
const reactions = [
  ["Fire", FireIcon],
  ["Clean", LightningIcon],
  ["MVP", CrownIcon],
  ["Funny", SmileyWinkIcon],
  ["Bravo", HandsClappingIcon],
] as const;
export default function ClipReactions({ src }: { src: string }) {
  const key = "nupix:reaction:" + src;
  const [burst, animate] = useState("");
  const [pick, setPick] = useState(() => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  return (
    <div className="reactions" role="group" aria-label="Your reaction on this device">
      {burst && (
        <b className="reaction-pop" key={burst} aria-hidden="true" onAnimationEnd={() => animate("")}>
          {burst}
        </b>
      )}
      {reactions.map(([label, Icon]) => (
        <button
          type="button"
          key={label}
          aria-pressed={pick === label}
          onClick={() => {
            const value = pick === label ? null : label;
            setPick(value);
            animate(
              document.documentElement.dataset.reduce === "true" ||
                matchMedia("(prefers-reduced-motion: reduce)").matches
                ? ""
                : (value ?? ""),
            );
            try {
              if (value) localStorage.setItem(key, value);
              else localStorage.removeItem(key);
            } catch {
              /* In private mode keep it for the current clip. */
            }
          }}
        >
          <Icon weight="duotone" />
          {label}
        </button>
      ))}
      <small>Your pick · this device</small>
    </div>
  );
}
