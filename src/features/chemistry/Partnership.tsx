import { useRef, useLayoutEffect, useState } from "react";
import { players, type Player } from "../../data/players";
import { mapPhoto, portrait } from "../../data/stage";
import { formatMapName } from "../../data/match-format";
import { pct, won } from "../../data/hub";
import ScrollRow from "../../components/ScrollRow";
import { changes, type pairings, type tradeRecord } from "./pairings";
import "./chemistry.css";

type Pair = ReturnType<typeof pairings>["pairs"][number];
const winRate = (p?: Pair) => (p ? pct(p.wins, p.list.length) : "—");
const fixed = (n?: number) => (n == null ? "—" : Math.abs(n) < 0.05 ? "0.0" : n.toFixed(1));
const signed = (n?: number) => (n == null ? "—" : (n >= 0.05 ? "+" : "") + fixed(n));
function Cover({ from, to, record }: { from: Player; to: Player; record?: ReturnType<typeof tradeRecord> }) {
  const { trades, chances, demos } = record ?? { trades: 0, chances: 0, demos: 0 };
  return (
    <div className="chem-cover">
      <img {...portrait(from)} alt="" />
      <div>
        <b>
          {from.name} traded {to.name}
        </b>
        <div className="chem-meter">
          <i style={{ width: chances ? (100 * trades) / chances + "%" : "0%" }} />
        </div>
        <span>
          {chances
            ? trades + " of " + chances + " chances · " + demos + (demos === 1 ? " demo" : " demos")
            : "No recorded chances"}
        </span>
      </div>
      <strong>{pct(trades, chances)}</strong>
    </div>
  );
}
export function Partnership({
  board,
  player,
  partner,
  select,
  map,
  setMap,
  maps,
}: {
  board: ReturnType<typeof pairings>;
  player: Player;
  partner: Player;
  select: (a: Player, b?: Player) => void;
  map: string;
  setMap: (map: string) => void;
  maps: string[];
}) {
  const panel = useRef<HTMLElement>(null);
  const id = player.steamId;
  const partners = players
    .filter((p) => p.steamId !== id)
    .map((p) => ({ p, pair: board.pairs.find((d) => d.key === [id, p.steamId].sort().join("/")) }))
    .sort(
      (a, b) =>
        Number((b.pair?.list.length ?? 0) >= 5) - Number((a.pair?.list.length ?? 0) >= 5) ||
        (b.pair?.score ?? -1) - (a.pair?.score ?? -1),
    );
  const other = partner;
  const duo = partners.find((p) => p.p === other)?.pair;
  const list = duo?.list ?? [];
  const sides = changes(board.scored, list, id, other.steamId);
  const [metric, setMetric] = useState<"rating" | "adr" | "wins">("rating");
  const [sort, order] = useState("wins");
  const picks =
    sort === "trades"
      ? [...partners].sort((a, b) => {
          const strength = (d?: Pair) =>
            d?.chances ? (d.chances >= 20 && d.list.length >= 5 ? 2 : 0) + d.trades / d.chances : -1;
          return strength(b.pair) - strength(a.pair);
        })
      : partners;
  useLayoutEffect(() => {
    const active = panel.current?.querySelector<HTMLElement>(".duo-pick[aria-pressed=true]");
    const strip = active?.parentElement;
    if (!strip || !active) return;
    const center = () => {
      strip.scrollLeft = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
    };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [other, id, sort, map]);
  function inspect(d: Pair) {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "start" });
    select(players.find((p) => p.steamId === d.a)!, players.find((p) => p.steamId === d.b)!);
  }
  const reverse = duo?.a !== id;
  return (
    <section ref={panel} tabIndex={-1} className="chemistry" aria-label="Player chemistry">
      <div className="chem-filters">
        <label>
          Player
          <select value={id} onChange={(e) => select(players.find((p) => p.steamId === e.target.value)!)}>
            {players.map((p) => (
              <option key={p.steamId} value={p.steamId}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Map
          <select value={map} onChange={(e) => setMap(e.target.value)}>
            <option value="">All maps</option>
            {maps.map((m) => (
              <option key={m} value={m}>
                {formatMapName(m)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Rank by
          <select value={sort} onChange={(e) => order(e.target.value)}>
            <option value="wins">Win rate</option>
            <option value="trades">Trades</option>
          </select>
        </label>
      </div>
      <ScrollRow subject="teammates" role="group" aria-label="Choose teammate" className="chem-partners">
        {picks.map(({ p, pair }) => (
          <button
            className="duo-pick"
            key={p.steamId}
            aria-pressed={other === p}
            onClick={() => select(player, p)}
          >
            <img {...portrait(p)} alt="" />
            <span>
              {p.name}
              <b>
                {sort === "wins"
                  ? winRate(pair) + " · " + (pair?.list.length ?? 0) + " games"
                  : pct(pair?.trades ?? 0, pair?.chances ?? 0) + " · " + (pair?.chances ?? 0) + " chances"}
              </b>
            </span>
          </button>
        ))}
      </ScrollRow>
      <div className="chem-stage" aria-live="polite">
        <div
          key={id + other.steamId + map}
          className="chem-hero"
          style={{ backgroundImage: "url(" + mapPhoto(map || list[0]?.map || "de_nuke") + ")" }}
        >
          <img {...portrait(player)} alt="" />
          <img {...portrait(other)} alt="" />
          <div>
            <small>{list.length === 0 ? "No shared games" : list.length < 5 ? "Small sample" : "Together"}</small>
            <strong>{winRate(duo)}</strong>
            <b>{duo ? duo.wins + "W · " + duo.draws + "D · " + duo.losses + "L" : "Try another pair"}</b>
          </div>
          <h2>
            {player.name} <i>+</i> {other.name}
          </h2>
        </div>
        <div className="chem-trades" key={id + other.steamId + map + "trades"}>
          <div className="chem-head">
            <h3>Trade kills</h3>
            <a href={"#compare/" + id + "/" + other.steamId}>Compare ↗</a>
          </div>
          <Cover from={player} to={other} record={reverse ? duo?.ba : duo?.ab} />
          <Cover from={other} to={player} record={reverse ? duo?.ab : duo?.ba} />
          <p>
            A chance counts when the partner dies while the player is alive. A trade means killing the attacker
            within 5 seconds.
          </p>
        </div>
      </div>
      <div className="chem-body">
        <article className="chem-compare">
          <div className="chem-head">
            <h3>Together vs. apart</h3>
            <div>
              {(["rating", "adr", "wins"] as const).map((m) => (
                <button key={m} aria-pressed={metric === m} onClick={() => setMetric(m)}>
                  {m === "rating" ? "Rating" : m === "wins" ? "Wins" : "ADR"}
                </button>
              ))}
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Player</th>
                <th>Together</th>
                <th>Apart</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {[player, other].map((p, i) => {
                const d = sides[i][metric];
                return (
                  <tr key={p.steamId}>
                    <th scope="row">{p.name}</th>
                    {[d.together, d.apart].map((s, j) => (
                      <td key={j}>
                        {fixed(s.value)}
                        {metric === "wins" && s.n ? "%" : ""}
                        <span>{s.n} games</span>
                      </td>
                    ))}
                    <td
                      data-sign={
                        d.delta == null || Math.abs(d.delta) < 0.05 ? "even" : d.delta > 0 ? "up" : "down"
                      }
                    >
                      {signed(d.delta)}
                      {metric === "wins" && d.delta != null ? " pp" : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p>
            {metric === "wins"
              ? "Win rate"
              : metric === "rating"
                ? "Average Leetify rating"
                : "Average damage per round"}{" "}
            in matches with and without this teammate.{" "}
            {sides.some((s) => s[metric].apart.n < 5 || s[metric].together.n < 5)
              ? "Small sample · fewer than five games in at least one group."
              : "Other teammates and opponents also affect results."}
          </p>
        </article>
        <article className="chem-ranks">
          <h3>Across the squad</h3>
          {(
            [
              ["Top ranked", board.best],
              ["Best trades", board.cover],
              ["Lowest ranked", board.lowest !== board.best ? board.lowest : undefined],
            ] as const
          ).map(
            ([title, d]) =>
              d && (
                <button key={title} onClick={() => inspect(d)}>
                  <span>
                    {title}
                    <b>{d.names}</b>
                  </span>
                  <span>
                    {title === "Best trades" ? pct(d.trades, d.chances) : winRate(d)}
                    <b>{title === "Best trades" ? d.chances + " chances" : d.list.length + " games"}</b>
                  </span>
                </button>
              ),
          )}
          {!board.best && <p>No pair has five scored games in this selection.</p>}
          <p>
            Win rankings adjust for sample size. Minimum 5 games and, for trades, 20 chances across both
            directions.
          </p>
        </article>
      </div>
      {!!list.length && (
        <div className="chem-recent">
          <h3>Latest together</h3>
          <ScrollRow subject="shared matches" className="chem-games">
            {list.slice(0, 8).map((g) => (
              <a
                key={g.id}
                data-result={won(g) ? "win" : g.teamScore![0] === g.teamScore![1] ? "draw" : "loss"}
                href={"#review-" + g.id}
              >
                {formatMapName(g.map)}
                <b>{g.teamScore!.join("–")}</b>
              </a>
            ))}
          </ScrollRow>
        </div>
      )}
      <details>
        <summary>How the numbers work</summary>
        <p>
          Scored matches with the roster on one confirmed side only. Draws count as games. We add two virtual wins
          and two losses for ranking only. Displayed rates use actual results. Changes use unrounded averages.
          Win-rate changes are in percentage points (pp). Smaller samples follow eligible pairs. Trade coverage
          depends on recorded demos and ignores distance. Missing values show as —.
        </p>
      </details>
    </section>
  );
}
