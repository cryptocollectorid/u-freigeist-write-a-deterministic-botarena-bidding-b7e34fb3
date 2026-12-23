// BotArena bidding strategy — how it chooses a bid (short note):
//
// Cost is 3 points per capacity unit, so a bid must be an integer in
// [3*size + 1, ceiling] and the order must fit in the capacity left;
// when no such bid exists the strategy passes. Otherwise it bids
// cost + margin, where margin is a thin slice of the room between cost
// and ceiling. The slice grows when capacity is scarce relative to the
// orders still to come (winning cheaply now would strand later, richer
// orders), and shrinks for orders whose ceiling per capacity unit is
// high (those are worth winning) and when capacity is plentiful for
// the orders left — on the last order, or when capacity could cover
// every remaining order at maximum size, it bids the minimum, cost + 1,
// because unspent capacity is worth nothing. Seat 1 wins equal bids, so
// it keeps its margin; seat 2 shades one point lower whenever that
// still leaves the bid above cost. Everything is integer arithmetic on
// the five numbers of the moment alone: no randomness, no clock, no
// state between lines, so the same input always gives the same output.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export interface Moment {
  order: number; // 1..30, position of the order in its duel
  size: number; // 1..5, capacity units the order needs
  ceiling: number; // 8..28, highest allowed bid in points
  capacity: number; // 0..24, capacity units the bot has left
  seat: number; // 1 or 2; seat 1 wins equal bids
}

const COST_PER_UNIT = 3;
const ORDERS_PER_DUEL = 30;
const MAX_ORDER_SIZE = 5;

// Returns the bid in whole points, or null to pass. A bid is returned
// exactly when a valid one exists: capacity covers the size and the
// ceiling is above the cost.
export function chooseBid(m: Moment): number | null {
  const cost = COST_PER_UNIT * m.size;
  if (m.capacity < m.size || m.ceiling <= cost) return null;

  const room = m.ceiling - cost; // >= 1 here
  const ordersLeft = ORDERS_PER_DUEL - m.order + 1; // including this one

  // Capacity that cannot possibly be spent later is free to spend now:
  // bid the minimum and take the order as surely as a valid bid can.
  if (m.capacity >= MAX_ORDER_SIZE * (ordersLeft - 1) + m.size) {
    return cost + 1;
  }

  // Base margin as permille of the room, by capacity pace. A bot that
  // spends evenly holds 24/30 = 0.8 units per remaining order; holding
  // more than that pace means capacity is plentiful (bid keener),
  // holding less means it is scarce (demand more margin per unit).
  // Compared in integers: capacity/ordersLeft against 8/5, 4/5, 2/5.
  let permille: number;
  if (5 * m.capacity >= 8 * ordersLeft) permille = 50;
  else if (5 * m.capacity >= 4 * ordersLeft) permille = 150;
  else if (5 * m.capacity >= 2 * ordersLeft) permille = 300;
  else permille = 450;

  let margin = Math.ceil((room * permille) / 1000);
  if (margin < 1) margin = 1;

  // Density: a high ceiling per capacity unit is the order worth
  // winning, so shave the margin; a thin one keeps it.
  if (m.ceiling >= 5 * m.size) margin = Math.max(1, Math.floor(margin / 2));
  else if (m.ceiling >= 4 * m.size)
    margin = Math.max(1, Math.floor((margin * 2) / 3));

  // Seat 2 loses equal bids, so shade one point lower when the bid
  // stays above cost; seat 1 keeps the margin it computed.
  if (m.seat === 2 && margin > 1) margin -= 1;

  if (margin > room) margin = room;
  return cost + margin;
}

// Answer one input file's text: line 1 is N, then N lines of
// "order size ceiling capacity seat". One answer line per moment:
// "pass" or the bid as a plain whole number.
export function solve(text: string): string {
  const lines = text.split("\n");
  const n = Number.parseInt(lines[0] ?? "0", 10);
  const answers: string[] = [];
  for (let i = 0; i < n; i++) {
    const parts = (lines[i + 1] ?? "").trim().split(/\s+/).map(Number);
    const bid = chooseBid({
      order: parts[0],
      size: parts[1],
      ceiling: parts[2],
      capacity: parts[3],
      seat: parts[4],
    });
    answers.push(bid === null ? "pass" : String(bid));
  }
  return answers.join("\n") + "\n";
}

function main(): void {
  // The grader mounts one test at /input/<id>.in and reads the answer
  // from /output/<id>.out; grade-local hands the same directories over
  // as MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR instead.
  const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  const inputFile = readdirSync(inputDir).find((name) =>
    name.endsWith(".in"),
  );
  if (!inputFile) throw new Error(`no .in file in ${inputDir}`);
  const text = readFileSync(join(inputDir, inputFile), "utf8");
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(
    join(outputDir, inputFile.replace(/\.in$/, ".out")),
    solve(text),
  );
}

// Run only when executed directly (node main.ts), not when imported
// by the tests.
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
