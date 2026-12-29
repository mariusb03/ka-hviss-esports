import { PlayIcon } from "@phosphor-icons/react";
import { players } from "../../data/players";
import { mapPhoto, portrait } from "../../data/stage";
import { highlightLibrary, type PublishedHighlight as Clip } from "../../replay/videos";
import { isReverseClip } from "../../replay/video-format";
import { clipName } from "./clip-display";

const categories: [string, (c: Clip) => boolean][] = [
  ["Clutch collection", (c) => c.kind === "clutch"],
  ["One tap wonders", (c) => c.kind === "one-tap" && !!c.singleShot],
  ["Absolute disasters", isReverseClip],
  ["Five down", (c) => c.kills >= 5],
];
const runs = categories
  .map(([name, test]) => ({ name, list: highlightLibrary.filter(test) }))
  .filter((run) => run.list.length);

export function Mixes({ weekly, pick }: { weekly?: Clip; pick: (list: Clip[]) => void }) {
  const features = weekly ? [{ name: "Clip of the week", list: [weekly] }, ...runs] : runs;
  if (!features.length) return null;
  return (
    <section className="film-shelf" aria-label="Watch collections">
      {features.map(({ name, list }) => {
        const featured = list[0];
        const member = players.find((p) => p.name.toLowerCase() === featured.player.toLowerCase());
        return (
          <button
            key={name}
            onClick={() => pick(list)}
            data-weekly={weekly === featured && name === "Clip of the week"}
          >
            <img className="shelf-map" loading="lazy" src={mapPhoto(featured.map)} alt="" />
            {member && <img className="shelf-player" loading="lazy" {...portrait(member)} alt="" />}
            <span>
              <PlayIcon weight="fill" aria-hidden />
              {list.length === 1 ? clipName(featured) : list.length + " clips"}
            </span>
            <strong>{name}</strong>
          </button>
        );
      })}
    </section>
  );
}
