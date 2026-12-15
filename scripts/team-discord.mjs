// Optional standalone worker. Run from the repository root.
import { readdirSync, readFileSync } from "node:fs";
import { players } from "../shared/players.ts";
import { highlightClipKey } from "../src/replay/video-format.ts";
import { members, row } from "../src/data/hub.ts";
import { mergeStatHistory } from "../src/data/match-stat-history.ts";
const { DISCORD_TOKEN, DISCORD_GUILD, DISCORD_CHANNEL } = process.env;
const base = "https://nupix.vercel.app/#";
const read = (dir) =>
  readdirSync(dir)
    .filter((n) => n.endsWith(".json"))
    .flatMap((n) => ({ id: n.slice(0, -5), data: JSON.parse(readFileSync(dir + "/" + n, "utf8")) }));
function archive() {
  return mergeStatHistory(
    read("src/data/stat-history").flatMap((f) => f.data),
    [],
  );
}
function clip() {
  for (const f of read("src/replay/video").sort((a, b) =>
    (b.data.finishedAt ?? "").localeCompare(a.data.finishedAt ?? ""),
  )) {
    const c = f.data.clips?.[0];
    if (c) return base + "highlights/" + f.id + "/" + highlightClipKey(c);
  }
  return base + "highlights";
}
function stats(games, p) {
  const list = games.map((g) => row(g, p.steamId)?.dpr).filter((x) => x != null);
  return { p, adr: list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0, n: list.length };
}
function latest(g) {
  return [
    g.map,
    g.teamScore?.join("–"),
    members(g)
      .map((x) => x.name)
      .join(", "),
    base + "review-" + g.id,
  ].join(" · ");
}
const commands = ["stats", "compare", "highlight", "lastmatch", "mapvote", "leaderboard"].map((name) => ({
  name,
  description: "Nupix " + name,
  options: (name === "compare" ? ["player", "other"] : name === "stats" ? ["player"] : []).map((n) => ({
    name: n,
    description: "Roster member",
    type: 3,
    required: true,
    choices: players.map((p) => ({ name: p.name, value: p.steamId })),
  })),
}));
function reply(name, ids) {
  const games = archive(),
    rank = players.map((p) => stats(games, p)).sort((a, b) => b.adr - a.adr);
  if (name === "lastmatch") return latest(games[0]);
  if (name === "highlight") return clip();
  if (name === "mapvote") return base + "map-prep";
  return (
    rank
      .filter((r) => !ids.length || ids.includes(r.p.steamId))
      .map((r) => r.p.name + " · " + r.adr.toFixed(1) + " ADR · " + r.n + " games")
      .join("\n") +
    "\n" +
    base +
    (name === "compare" ? "compare/" + ids.join("/") : name === "stats" ? "player/" + ids[0] : "leaderboards")
  );
}
if (process.argv.includes("--check")) {
  for (const c of commands)
    console.log(
      c.name,
      reply(
        c.name,
        players.slice(0, c.options.length).map((p) => p.steamId),
      ).length,
    );
} else {
  if (!DISCORD_TOKEN || !DISCORD_GUILD) throw Error("Configure the bot token and guild first");
  const { Client, GatewayIntentBits } = await import("discord.js");
  const client = new Client({ intents: [GatewayIntentBits.Guilds], allowedMentions: { parse: [] } });
  client.once("clientReady", async () => {
    const guild = await client.guilds.fetch(DISCORD_GUILD);
    for (const cmd of commands) await guild.commands.create(cmd);
    if (DISCORD_CHANNEL && process.argv.includes("--announce")) {
      const channel = await guild.channels.fetch(DISCORD_CHANNEL);
      let prev = [archive()[0].id, clip()];
      setInterval(async () => {
        try {
          const g = archive()[0],
            next = [g.id, clip()];
          for (const i of [0, 1])
            if (next[i] !== prev[i]) {
              await channel.send(i ? next[i] : latest(g));
              prev[i] = next[i];
            }
        } catch {
          console.warn("Archive check failed");
        }
      }, 60000);
    }
  });
  client.on("interactionCreate", async (i) => {
    if (!i.isChatInputCommand() || i.guildId !== DISCORD_GUILD || !commands.some((c) => c.name === i.commandName))
      return;
    try {
      if (i.commandName === "mapvote")
        return await i.reply({
          content: base + "map-prep",
          poll: {
            question: { text: "Which map next?" },
            answers: [
              "Mirage",
              "Nuke",
              "Dust II",
              "Inferno",
              "Anubis",
              "Ancient",
              "Cache",
              "Overpass",
              "Train",
            ].map((text) => ({ text })),
            duration: 1,
            allowMultiselect: false,
          },
        });
      await i.reply(
        reply(
          i.commandName,
          i.options.data.map((x) => x.value),
        ),
      );
    } catch {
      console.warn("Command failed");
    }
  });
  await client.login(DISCORD_TOKEN);
}
