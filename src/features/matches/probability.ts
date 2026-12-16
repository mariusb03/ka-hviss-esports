import type { ReviewRound } from "../../data/match-review.ts";

// MR12 with MR3 overtime. Condition on a decisive result, as in forecast().
// At a tied overtime restart, either team can win the six-round set 4–0, 4–1 or 4–2.
function model(p: number) {
  const q = 1 - p;
  const sweep = (x: number, y: number) => x ** 4 * (1 + 4 * y + 10 * y * y);
  const overtime = sweep(p, q) / (sweep(p, q) + sweep(q, p));
  const memo = new Map<number, number>();
  function win(a: number, b: number): number {
    if (a >= 12 && b >= 12) {
      if (a === b && a % 3 === 0) return overtime;
      if (a >= 15 && b >= 15) return win(a - 3, b - 3);
      if (a === 16) return 1;
      if (b === 16) return 0;
    } else {
      if (a === 13) return 1;
      if (b === 13) return 0;
    }
    const key = a * 17 + b;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    const result = p * win(a + 1, b) + q * win(a, b + 1);
    memo.set(key, result);
    return result;
  }
  return win;
}

// Infer the constant round chance which reproduces the match card's opening estimate.
function fit(initial: number) {
  let low = 0,
    high = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2;
    if (model(mid)(0, 0) * 100 < initial) low = mid;
    else high = mid;
  }
  return model((low + high) / 2);
}
export function roundOdds(rounds: readonly ReviewRound[], initial: number, own?: number, other?: number) {
  if (!rounds.length || rounds.length > 300 || !(initial > 0 && initial < 100)) return null;
  const win = fit(initial);
  const percent = (a: number, b: number) => Math.round(win(a, b) * 1000) / 10;
  let a = 0,
    b = 0;
  const points = [];
  for (const [index, r] of rounds.entries()) {
    if (r.number !== index + 1 || !r.winner) return null;
    const won = r.winner === "main";
    const before = percent(a, b);
    const alternate = won ? percent(a, b + 1) : percent(a + 1, b);
    if (won) a++;
    else b++;
    const target = Math.min(a, b) < 12 ? 13 : 16 + 3 * Math.floor((Math.min(a, b) - 12) / 3);
    const finished = Math.max(a, b) === target;
    if (finished && index !== rounds.length - 1) return null;
    const after = percent(a, b);
    points.push({
      round: r.number,
      side: r.side,
      won,
      a,
      b,
      before,
      after,
      alternate,
      change: Math.round((after - before) * 10) / 10,
      finished,
    });
  }
  if ((own != null && a !== own) || (other != null && b !== other)) return null;
  return points;
}

export function roundContext(rounds: ReviewRound[], number: number, opening?: number) {
  const side = rounds.find((r) => r.number === number)?.side;
  if (!side) return;
  const prefix = rounds.slice(0, number - 1);
  const p = roundOdds([...prefix, { number, side, winner: "main" }], opening ?? 50)?.at(-1);
  if (!p) return { side };
  const difference = p.after - p.alternate;
  return {
    side,
    win: p.after,
    loss: p.alternate,
    prior: difference > 1 ? (p.before - p.alternate) / difference : 0.5,
    neutral: opening == null,
  };
}
