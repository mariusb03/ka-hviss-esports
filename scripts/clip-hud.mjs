const tickRate = 64;
const centisecond = tick => Math.round(tick * 100 / tickRate);
const hudText = value => String(value).replace(/[{}\\\r\n\u0000-\u001f]/g, "").slice(0, 30);

export function clipHud({ side, playerId, round, segments }) {
  if (!round.openingAlive) return [];
  const enemySide = side === "CT" ? "T" : "CT";
  const events = round.eliminations ?? [];
  const cues = [];
  const feed = [];
  let enemies = round.openingAlive[enemySide];
  let next = 0;
  let elapsed = 0;
  const eventTick = event => round.tick + Math.round(event.seconds * tickRate);
  function apply(event, visible) {
    if (event.victim.side === enemySide) enemies = Math.max(0, enemies - 1);
    if (visible && event.attacker?.id === playerId && event.victim.id !== playerId) {
      feed.push({ victim: event.victim.name, weapon: event.weapon, teamkill: event.victim.side === side });
    }
  }
  for (const { startTick, endTick } of segments) {
    while (next < events.length && eventTick(events[next]) < startTick) apply(events[next++], false);
    let start = elapsed;
    function emit(end) {
      if (centisecond(end) > centisecond(start)) {
        cues.push({ start: centisecond(start), end: centisecond(end), enemies, feed: feed.slice(-5) });
      }
      start = end;
    }
    while (next < events.length && eventTick(events[next]) < endTick) {
      emit(elapsed + eventTick(events[next]) - startTick);
      apply(events[next++], true);
    }
    elapsed += endTick - startTick;
    emit(elapsed);
  }
  return cues;
}

function timestamp(cs) {
  return [
    Math.floor(cs / 360000),
    String(Math.floor(cs / 6000) % 60).padStart(2, "0"),
    String(Math.floor(cs / 100) % 60).padStart(2, "0"),
  ].join(":") + "." + String(cs % 100).padStart(2, "0");
}

export function clipHudSubtitles(cues, player, side) {
  const opponent = side === "CT" ? "T" : "CT";
  const header = [
    "[Script Info]", "ScriptType: v4.00+", "PlayResX: 1280", "PlayResY: 720", "WrapStyle: 2", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Count,Arial,24,&H00FFFFFF,&H00FFFFFF,&H32131317,&H32131317,-1,0,0,0,100,100,0,0,3,5,0,7,26,26,226,1",
    "Style: Feed,Arial,21,&H00FFFFFF,&H00FFFFFF,&H32131317,&H32131317,-1,0,0,0,100,100,0,0,3,5,0,9,26,26,26,1",
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  const dialogue = (cue, style, content) =>
    `Dialogue: 0,${timestamp(cue.start)},${timestamp(cue.end)},${style},,0,0,0,,${content}`;
  const name = hudText(player);
  for (const cue of cues) {
    header.push(dialogue(cue, "Count", `${opponent} · ${cue.enemies} ${cue.enemies === 1 ? "enemy" : "enemies"} left`));
    if (cue.feed.length) {
      const lines = cue.feed.map(({ victim, weapon, teamkill }) =>
        `${name}  ·  ${hudText(weapon || "kill").replaceAll("_", " ").toUpperCase()}  ›  ${hudText(victim)}${teamkill ? " (team)" : ""}`);
      header.push(dialogue(cue, "Feed", lines.join("\\N")));
    }
  }
  return header.join("\n") + "\n";
}
