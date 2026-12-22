import assert from "node:assert/strict";
import test from "node:test";
import { DIM, buildPanels } from "./body.mjs";
import { ASSEMBLIES, BUSES, EDGES, LINKS, NODES, SCENARIOS, TOUR, UNITS } from "./data.mjs";
import VOICE from "./voice.json" with { type: "json" };

test("the body matches the published dimensions within 1 cm", () => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of Object.values(buildPanels())) for (let i = 0; i < p.pos.length; i++) { const k = i % 3, v = p.pos[i]; assert.ok(Number.isFinite(v)); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }
  assert.ok(Math.abs(hi[0] - lo[0] - DIM.L) < 0.01, `length ${hi[0] - lo[0]}`);
  assert.ok(Math.abs(hi[1] - DIM.H) < 0.01, `height ${hi[1]}`);
  // The published 1.829 includes the door handles, so the sheet metal is narrower.
  assert.ok(2 * hi[2] <= DIM.W && 2 * hi[2] > DIM.W - 0.05, `width ${2 * hi[2]}`);
});

test("every wire joins known units over a known bus", () => {
  const ids = new Set(UNITS.map((u) => u.id));
  assert.equal(ids.size, UNITS.length);
  for (const [a, b, bus] of [...LINKS, ...SCENARIOS.flatMap((s) => s.steps.flatMap((t) => t.w))]) assert.ok(ids.has(a) && ids.has(b) && BUSES[bus], `${a} ${b} ${bus}`);
  for (const s of SCENARIOS) for (const t of s.steps) for (const u of t.u) assert.ok(ids.has(u), u);
  for (const u of UNITS) assert.ok(NODES[u.node], u.id);
  for (const [a, b] of EDGES) assert.ok(NODES[a] && NODES[b], `${a} ${b}`);
});

test("the recorded narration matches the current text", () => {
  const want = Object.fromEntries([...TOUR.map((s, i) => [`tour${i}`, s.say]), ...ASSEMBLIES.map((a) => [`part-${a.id}`, a.say]), ...SCENARIOS.flatMap((s) => s.steps.map((t, i) => [s.id + i, t.say]))]);
  assert.deepEqual(Object.fromEntries(Object.entries(VOICE).map(([k, v]) => [k, v.text])), want);
});
