import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { estimate, roundMoney, UK_AVERAGE } from "../src/lib/pricing";
import { GeneratedGuideSchema, ScoutResponseSchema } from "../src/lib/schemas";
import { toSlug } from "../src/lib/slug";

const sample = JSON.parse(readFileSync(new URL("./fixtures/sample-guide.json", import.meta.url), "utf8"));
const clone = () => structuredClone(sample);

function issues(value: unknown): string {
  const result = GeneratedGuideSchema.safeParse(value);
  return result.success ? "" : result.error.issues.map((i) => i.message).join(" | ");
}

test("realistic guide passes validation", () => {
  assert.equal(issues(sample), "");
});

test("rejects breakdown shares that do not sum to 100", () => {
  const g = clone();
  g.breakdown.items[0].share_percent += 10;
  assert.match(issues(g), /sum to 100/);
});

test("rejects a guide without a waste_disposal item", () => {
  const g = clone();
  g.breakdown.items = g.breakdown.items.filter((i: { component: string }) => i.component !== "waste_disposal");
  g.breakdown.items[0].share_percent += 4;
  assert.match(issues(g), /waste_disposal/);
});

test("rejects inverted or absurdly wide price ranges", () => {
  const inverted = clone();
  inverted.base_cost_max = 1000;
  assert.match(issues(inverted), /must exceed/);
  const wide = clone();
  wide.base_cost_max = 9000;
  assert.match(issues(wide), /at most 4x/);
});

test("rejects missing or duplicated regions", () => {
  const g = clone();
  g.regional_multipliers[1] = { region: "London", multiplier: 1.2 };
  assert.match(issues(g), /exactly once/);
});

test("rejects empty arrays and per-job guides with a size slider", () => {
  const g = clone();
  g.faqs = [];
  g.checklist.questions_to_ask = [];
  assert.notEqual(issues(g), "");
  const perJob = clone();
  perJob.unit_type = "per job";
  assert.match(issues(perJob), /per job/);
});

test("rejects implausible domestic totals", () => {
  const g = clone();
  g.base_cost_min = 30000;
  g.base_cost_max = 60000;
  assert.match(issues(g), /sanity cap/);
});

test("estimate: standard tier, UK average, default size", () => {
  const g = GeneratedGuideSchema.parse(sample);
  const e = estimate(
    { base_cost_min: g.base_cost_min, base_cost_max: g.base_cost_max, breakdown: g.breakdown, regional_multipliers: g.regional_multipliers },
    { quantity: 30, tier: "standard", region: UK_AVERAGE },
  );
  assert.deepEqual(e.subtotal, { min: 45000, max: 78000 });
  assert.deepEqual(e.vat, { min: 9000, max: 15600 });
  assert.deepEqual(e.total, { min: 54000, max: 93600 });
  assert.equal(e.lines.length, 6);
  assert.equal(e.minimumChargeApplied, false);
});

test("estimate: region, tier, clamping and minimum charge", () => {
  const g = GeneratedGuideSchema.parse(sample);
  const input = { base_cost_min: g.base_cost_min, base_cost_max: g.base_cost_max, breakdown: g.breakdown, regional_multipliers: g.regional_multipliers };
  const london = estimate(input, { quantity: 30, tier: "premium", region: "London" });
  assert.equal(london.subtotal.min, roundMoney(1500 * 30 * 1.45 * 1.3));
  const clamped = estimate(input, { quantity: 999, tier: "standard", region: UK_AVERAGE });
  assert.equal(clamped.subtotal.min, 1500 * 60);
  const small = estimate(input, { quantity: 15, tier: "budget", region: "North East" });
  assert.equal(small.minimumChargeApplied, true);
  assert.equal(small.subtotal.min, roundMoney(25000 * 0.87));
});

test("scout schema and slug normalisation", () => {
  assert.ok(ScoutResponseSchema.safeParse({ topics: [{ project_title: "Garage Conversion Cost", slug: "garage-conversion-cost", category: "Extensions" }] }).success);
  assert.ok(!ScoutResponseSchema.safeParse({ topics: [{ project_title: "Garage Conversion Cost", slug: "Garage Conversion", category: "Extensions" }] }).success);
  assert.ok(!ScoutResponseSchema.safeParse({ topics: [] }).success);
  assert.equal(toSlug("Windows & Doors: uPVC Front Door Cost"), "windows-and-doors-upvc-front-door-cost");
});
