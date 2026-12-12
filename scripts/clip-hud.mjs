const tickRate = 64;
const centisecond = tick => Math.round(tick * 100 / tickRate);
const playerName = value => [...String(value).replace(/[{}\\\u0000-\u001f]/g, "")].slice(0, 26).join("");

const teamColor = { T: "&H82CCF5&", CT: "&HF5C38D&" };

// Original silhouettes for weapon classes, sized to fit between the player names.
const icons = {
  rifle: "m 0 5 l 9 5 12 2 28 2 28 5 45 5 45 8 27 8 25 15 20 15 21 9 15 9 13 13 9 13 9 9 0 11",
  sniper: "m 0 6 l 9 6 13 4 16 4 16 1 28 1 28 4 32 4 32 6 48 6 48 9 25 9 23 14 18 14 19 9 13 9 10 13 0 13",
  pistol: "m 1 3 l 28 3 28 7 15 7 13 15 6 15 7 7 1 7",
  knife: "m 0 9 l 10 9 11 6 14 6 14 8 29 3 26 9 16 12 14 11 14 13 11 13 11 11 0 11",
  utility: "m 11 4 l 11 2 18 2 18 5 21 7 21 12 17 16 10 16 6 12 6 8 9 5",
  other: "m 7 2 l 20 2 23 6 23 11 18 15 9 15 4 11 4 6",
};

function weaponIcon(weapon = "") {
  const name = weapon.replace(/^weapon_/, "");
  if (/knife|bayonet/.test(name)) return icons.knife;
  if (/grenade|molotov|inferno|flashbang|decoy|smoke|c4/.test(name)) return icons.utility;
  if (/^(awp|ssg08|scar20|g3sg1)$/.test(name)) return icons.sniper;
  if (/^(glock|hkp2000|usp_silencer|p250|deagle|revolver|tec9|fiveseven|elite|cz75a|taser)$/.test(name)) return icons.pistol;
  if (name && !/^(world|fall|trigger_hurt)$/.test(name)) return icons.rifle;
  return icons.other;
}

export function clipHud({ playerId, round, segments }) {
  const kills = (round.eliminations ?? []).filter(event =>
    event.attacker?.id === playerId && event.victim.id !== playerId);
  const cues = [];
  const feed = [];
  let elapsed = 0;
  let next = 0;
  const atTick = event => round.tick + Math.round(event.seconds * tickRate);
  for (const { startTick, endTick } of segments) {
    while (next < kills.length && atTick(kills[next]) < startTick) next++;
    let start = elapsed;
    function emit(end) {
      if (feed.length && centisecond(end) > centisecond(start)) {
        cues.push({ start: centisecond(start), end: centisecond(end), feed: feed.slice(-5) });
      }
      start = end;
    }
    while (next < kills.length && atTick(kills[next]) < endTick) {
      const event = kills[next++];
      emit(elapsed + atTick(event) - startTick);
      feed.push(event);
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

export function clipHudSubtitles(cues, player) {
  const header = [
    "[Script Info]", "ScriptType: v4.00+", "PlayResX: 1280", "PlayResY: 720", "WrapStyle: 2", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Feed,Segoe UI,21,&H00F2F3F5,&H00F2F3F5,&H301F1716,&H301F1716,-1,0,0,0,100,100,0,0,3,5,0,9,24,24,26,1",
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  const name = playerName(player);
  for (const cue of cues) {
    for (const [index, event] of cue.feed.entries()) {
      const { attacker, victim, weapon, headshot } = event;
      const teamkill = attacker.side === victim.side ? "\\3c&H482F7C&" : "";
      const row = "{\\an9\\pos(1256," + (29 + 30 * index) + ")" + teamkill + "\\1c" + teamColor[attacker.side] + "}" + name +
        "\\h\\h{\\1c&HF5F3F2&\\p1}" + weaponIcon(weapon) + "{\\p0}" +
        (headshot ? "\\h⊙" : "") + "\\h\\h{\\1c" + teamColor[victim.side] + "}" + playerName(victim.name);
      header.push("Dialogue: 0," + timestamp(cue.start) + "," + timestamp(cue.end) + ",Feed,,0,0,0,," + row);
    }
  }
  return header.join("\n") + "\n";
}
