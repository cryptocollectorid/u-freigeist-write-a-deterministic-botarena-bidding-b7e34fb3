// Exhaustive tests for the BotArena bidding strategy in main.ts.
// Run: node test.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chooseBid, solve } from "./main.ts";

const here = dirname(fileURLToPath(import.meta.url));

// 1. Exhaustive: every order x size x ceiling x capacity x seat.
//    A bid comes back exactly when a valid bid exists, it is always a
//    whole number above cost and at or below the ceiling, and two
//    calls on the same moment agree (determinism).
let checked = 0;
let bids = 0;
let passes = 0;
for (let order = 1; order <= 30; order++) {
  for (let size = 1; size <= 5; size++) {
    for (let ceiling = 8; ceiling <= 28; ceiling++) {
      for (let capacity = 0; capacity <= 24; capacity++) {
        for (const seat of [1, 2]) {
          const m = { order, size, ceiling, capacity, seat };
          const cost = 3 * size;
          const validExists = capacity >= size && ceiling > cost;
          const bid = chooseBid(m);
          assert.equal(chooseBid(m), bid, `not deterministic: ${JSON.stringify(m)}`);
          if (!validExists) {
            assert.equal(bid, null, `must pass: ${JSON.stringify(m)} got ${bid}`);
            passes++;
          } else {
            assert.ok(Number.isInteger(bid), `bid not integer: ${JSON.stringify(m)}`);
            assert.ok(bid > cost, `bid at/below cost: ${JSON.stringify(m)} got ${bid}`);
            assert.ok(bid <= ceiling, `bid above ceiling: ${JSON.stringify(m)} got ${bid}`);
            bids++;
          }
          checked++;
        }
      }
    }
  }
}
assert.ok(bids > 0, "a bidding strategy bids");
console.log(`exhaustive: ${checked} moments, ${bids} bids, ${passes} passes, all valid + deterministic`);

// 2. Spot checks of the strategy's shape.
assert.equal(chooseBid({ order: 1, size: 5, ceiling: 15, capacity: 24, seat: 1 }), null); // ceiling == cost
assert.equal(chooseBid({ order: 1, size: 5, ceiling: 16, capacity: 5, seat: 2 }), 16); // only valid bid
assert.equal(chooseBid({ order: 30, size: 2, ceiling: 28, capacity: 24, seat: 1 }), 7); // last order: minimum bid
assert.equal(chooseBid({ order: 1, size: 3, ceiling: 28, capacity: 2, seat: 1 }), null); // capacity short
const seat1 = chooseBid({ order: 1, size: 1, ceiling: 28, capacity: 24, seat: 1 });
const seat2 = chooseBid({ order: 1, size: 1, ceiling: 28, capacity: 24, seat: 2 });
assert.ok(seat2 <= seat1, "seat 2 never bids above seat 1 on the same moment");
console.log(`spot checks ok (seat1=${seat1}, seat2=${seat2} on size 1 / ceiling 28 / order 1)`);

// 3. solve(): line format, pass spelling, plain whole numbers.
const out = solve("4\n1 3 10 24 1\n2 5 10 21 1\n3 2 10 21 2\n30 1 8 24 1\n");
const lines = out.trimEnd().split("\n");
assert.equal(lines.length, 4);
assert.equal(lines[1], "pass"); // size 5, ceiling 10 <= cost 15
for (const line of lines) assert.match(line, /^(pass|[1-9][0-9]*)$/);
console.log(`solve() ok: ${JSON.stringify(lines)}`);

// 4. Integration: run main.ts as the grader does (input dir -> output
//    dir) on the full size/ceiling/capacity sweep, twice, and require
//    byte-identical, rule-valid answers both times.
const moments = [];
for (let size = 1; size <= 5; size++)
  for (let ceiling = 8; ceiling <= 28; ceiling++)
    for (let capacity = 0; capacity <= 24; capacity++)
      moments.push([1, size, ceiling, capacity, (size + ceiling + capacity) % 2 + 1]);
const input = `${moments.length}\n` + moments.map((m) => m.join(" ")).join("\n") + "\n";

function runOnce() {
  const dir = mkdtempSync(join(tmpdir(), "botarena-"));
  const inDir = join(dir, "in");
  const outDir = join(dir, "out");
  execFileSync("mkdir", ["-p", inDir, outDir]);
  writeFileSync(join(inDir, "sweep.in"), input);
  execFileSync(process.execPath, [join(here, "main.ts")], {
    env: { ...process.env, MAKEFUN_INPUT_DIR: inDir, MAKEFUN_OUTPUT_DIR: outDir },
  });
  return readFileSync(join(outDir, "sweep.out"), "utf8");
}
const first = runOnce();
const second = runOnce();
assert.equal(second, first, "two runs must write the same bytes");
const answers = first.trimEnd().split("\n");
assert.equal(answers.length, moments.length);
let sweepBids = 0;
moments.forEach(([, size, ceiling, capacity], i) => {
  const a = answers[i];
  if (a === "pass") {
    assert.ok(capacity < size || ceiling <= 3 * size, `pass where a bid exists: ${moments[i]}`);
  } else {
    const bid = Number(a);
    assert.ok(bid > 3 * size && bid <= ceiling && capacity >= size, `invalid bid ${a} for ${moments[i]}`);
    sweepBids++;
  }
});
assert.ok(sweepBids > 0);
console.log(`integration: ${moments.length} sweep moments, ${sweepBids} bids, two runs byte-identical`);

console.log("all tests passed");
