// Covers every test case from the Sales Incentive spec, plus the slab engine's progressive-split
// behavior on its own. Run with: npm test  (or: node --test)
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { calcFlatIncentive, calcSlabIncentive, validateSlabs } = require("../src/utils/incentiveCalc");

test("flat incentive — spec test cases", () => {
  const cases = [
    { baseAmount: 2250, bankCharges: 41, rate: 0.35, calculated: 773.15, final: 773 },
    { baseAmount: 1990, bankCharges: 0, rate: 0.35, calculated: 696.50, final: 697 },
    { baseAmount: 1286, bankCharges: 0, rate: 0.20, calculated: 257.20, final: 257 },
    { baseAmount: 5500, bankCharges: 126, rate: 0.40, calculated: 2149.60, final: 2150 },
  ];
  for (const c of cases) {
    const r = calcFlatIncentive(c);
    assert.equal(r.calculatedAmount, c.calculated, `calculatedAmount for base ${c.baseAmount}`);
    assert.equal(r.finalAmount, c.final, `finalAmount for base ${c.baseAmount}`);
  }
});

test("flat incentive — admin can override the final amount instead of the rounded default", () => {
  // The spec allows keeping 2,149.60 unrounded instead of 2,150 — that's just final_amount being
  // set to calculatedAmount by the caller (with override_note required), not a different formula;
  // this only confirms calculatedAmount itself stays the exact unrounded figure to override to.
  const r = calcFlatIncentive({ baseAmount: 5500, bankCharges: 126, rate: 0.40 });
  assert.equal(r.calculatedAmount, 2149.60);
});

const SAMPLE_SLABS = [
  { from: 0, to: 2500, rate: 0 },
  { from: 2501, to: 9643, rate: 0.35 },
  { from: 9644, to: null, rate: 0.20 },
];

test("slab incentive — spec's monthly-collected test cases (single payment covers the whole month)", () => {
  const cases = [
    { monthlyCollected: 2500, incentive: 0 },
    { monthlyCollected: 6500, incentive: 1400 },
    { monthlyCollected: 9643, incentive: 2500 },
    { monthlyCollected: 14643, incentive: 3500 },
  ];
  for (const c of cases) {
    const r = calcSlabIncentive({ priorMonthlyNet: 0, baseAmount: c.monthlyCollected, slabs: SAMPLE_SLABS });
    assert.equal(r.finalAmount, c.incentive, `incentive for ${c.monthlyCollected} collected`);
  }
});

test("slab incentive — a later payment only pays slab rates on the NEW portion it adds", () => {
  // Salesperson already collected 2,500 this month (slab 1, 0%) via earlier payments; this new
  // payment of 4,000 lands entirely in slab 2 (35%) since 2,500 + 4,000 = 6,500, same boundary as
  // the "6,500 total -> 1,400" case above, split differently across two payments instead of one.
  const r = calcSlabIncentive({ priorMonthlyNet: 2500, baseAmount: 4000, slabs: SAMPLE_SLABS });
  assert.equal(r.finalAmount, 1400);
  assert.equal(r.breakdown.length, 1);
  assert.equal(r.breakdown[0].rate, 0.35);
});

test("slab incentive — a single payment that straddles two slabs splits automatically", () => {
  // Already at 8,000 collected (inside slab 2, which runs up to 9,643). A 3,000 payment pushes the
  // total to 11,000: 1,643 of it still in slab 2 (35%), the remaining 1,357 spills into slab 3 (20%).
  const r = calcSlabIncentive({ priorMonthlyNet: 8000, baseAmount: 3000, slabs: SAMPLE_SLABS });
  assert.equal(r.breakdown.length, 2);
  assert.equal(r.breakdown[0].rate, 0.35);
  assert.equal(r.breakdown[0].portion, 1643);
  assert.equal(r.breakdown[1].rate, 0.20);
  assert.equal(r.breakdown[1].portion, 1357);
  // 1643*0.35 = 575.05, 1357*0.20 = 271.40 -> 846.45 -> rounds to 846
  assert.equal(r.calculatedAmount, 846.45);
  assert.equal(r.finalAmount, 846);
});

test("slab incentive — bank charges/other costs shrink net amount before slab boundaries apply", () => {
  const r = calcSlabIncentive({ priorMonthlyNet: 0, baseAmount: 6500, bankCharges: 100, otherCosts: 0, slabs: SAMPLE_SLABS });
  // net = 6400: 2,500 in slab 1 (0%), 3,900 in slab 2 (35%) = 1,365
  assert.equal(r.netAmount, 6400);
  assert.equal(r.calculatedAmount, 1365);
  assert.equal(r.finalAmount, 1365);
});

test("validateSlabs rejects an out-of-order or non-open-ended-last slab list", () => {
  assert.throws(() => validateSlabs([]));
  assert.throws(() => validateSlabs([{ from: 0, to: 100, rate: 0.1 }, { from: 101, to: 50, rate: 0.2 }]));
  assert.throws(() => validateSlabs([{ from: 0, to: null, rate: 0.1 }, { from: 101, to: 200, rate: 0.2 }]));
  assert.throws(() => validateSlabs([{ from: 0, to: 100, rate: 1.5 }]));
  assert.doesNotThrow(() => validateSlabs(SAMPLE_SLABS));
});
