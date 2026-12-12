import { clipHudVersion, highlightClipKey, isReverseClip, videoVersion } from "../src/replay/video-format.ts";
import { cutAroundEvents } from "../src/replay/highlights.ts";

function clipGroups(manifest) {
  return [
    ["clips", manifest.version],
    ["reverseClips", videoVersion],
    ["previousClips", 2],
  ];
}

function refreshKey({ clip, version }) {
  return `${clip.assetVersion ?? version}:${highlightClipKey(clip)}`;
}

export function clipsToRefresh(manifest) {
  if (!manifest) return [];
  const skipped = new Set(manifest.hudRefreshSkipped);
  return clipGroups(manifest).flatMap(([group, version]) => (manifest[group] ?? [])
    .filter(clip => clip.hudVersion !== clipHudVersion && !skipped.has(refreshKey({ clip, version })))
    .map(clip => ({ clip, version })));
}

export function applyClipRefresh(manifest, rendered, skipped) {
  const updates = new Map(rendered.map(({ clip, assetVersion }) => [refreshKey({ clip, version: assetVersion }), clip]));
  const revised = { ...manifest };
  for (const [group, version] of clipGroups(manifest)) {
    if (manifest[group]) {
      revised[group] = manifest[group].map(clip => updates.get(refreshKey({ clip, version })) ?? clip);
    }
  }
  const unavailable = [...new Set([...(manifest.hudRefreshSkipped ?? []), ...skipped.map(refreshKey)])];
  if (unavailable.length) revised.hudRefreshSkipped = unavailable;
  return revised;
}

const normalizeName = name => name?.trim().toLowerCase();

export function rebuildClip({ clip }, candidates, round, rosterNames, aliases) {
  const names = new Set([normalizeName(clip.player), normalizeName(clip.name)].filter(Boolean));
  const samePlayer = attacker =>
    [attacker.name, rosterNames.get(attacker.id), aliases?.get(attacker.id)].some(name => names.has(normalizeName(name)));
  const reverse = isReverseClip(clip);
  const nearby = candidates.filter(play => play.round === clip.round && isReverseClip(play) === reverse &&
    samePlayer({ id: play.attackerId, name: play.name }) && Math.abs(play.momentMs - clip.momentMs) <= 400 &&
    (reverse ? play.kind === clip.kind : play.kills === clip.kills));
  nearby.sort((a, b) => Number(b.kind === clip.kind) - Number(a.kind === clip.kind) ||
    Math.abs(a.momentMs - clip.momentMs) - Math.abs(b.momentMs - clip.momentMs));
  if (nearby[0]) return nearby[0];

  if (!round || reverse || !clip.kills) return;
  const frags = (round.eliminations ?? []).filter(event => event.attacker &&
    event.attacker.side !== event.victim.side && samePlayer(event.attacker));
  const first = frags.findIndex(frag => Math.abs(frag.seconds * 1000 - clip.momentMs) <= 400);
  if (first < 0) return;
  const kills = frags.slice(first, first + clip.kills);
  if (kills.length !== clip.kills) return;
  const anchor = kills[0];
  if (clip.kills < 4 && !clip.clutch && kills.at(-1).seconds - anchor.seconds > 24) return;
  return { attackerId: anchor.attacker.id, segments: cutAroundEvents(kills.map(kill => kill.seconds), round.endSeconds) };
}
