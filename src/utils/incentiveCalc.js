// Pure calculation engine for Sales Incentives — no DB, no Express, just numbers in and numbers
// out, so it can be unit-tested directly (see test/incentiveCalc.test.js) and reused identically
// by both the live payment-recorded hook and the admin "test an amount against a plan" calculator
// (Incentive Settings screen).
//
// Both calculators share the same two-step rounding rule: compute to full precision first
// (`calculatedAmount`, kept at 2 decimals for display), then round that to the nearest whole QAR
// for `finalAmount` — admin can override finalAmount afterwards with a note (see incentive_lines
// .override_note), but never the calculatedAmount, which always reflects the formula honestly.

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const roundQar = (n) => Math.round(n + Number.EPSILON);

/**
 * Net Amount = Collected (Professional Fee) amount − Bank charges − Other costs. Shared by both
 * flat and slab calculations — slab boundaries are measured against this same net figure, not the
 * raw collected amount, so a payment with heavy bank charges can't push a salesperson into a
 * higher slab than what they actually banked.
 */
function netAmountOf({ baseAmount, bankCharges = 0, otherCosts = 0 }) {
  return round2(Number(baseAmount || 0) - Number(bankCharges || 0) - Number(otherCosts || 0));
}

/** Flat-percentage incentive: one rate applied to the whole net amount. */
function calcFlatIncentive({ baseAmount, bankCharges = 0, otherCosts = 0, rate }) {
  const netAmount = netAmountOf({ baseAmount, bankCharges, otherCosts });
  const calculatedAmount = round2(Math.max(0, netAmount) * Number(rate || 0));
  return { netAmount, rate: Number(rate || 0), calculatedAmount, finalAmount: roundQar(calculatedAmount) };
}

/**
 * Validates a slab list before it's saved as a plan: sorted ascending by `to`, every `to` strictly
 * greater than the previous one, and only the last slab may have `to: null` ("and above"). Throws
 * a plain Error with a human-readable message — callers (the Incentive Settings route) turn that
 * into a 400 response as-is.
 */
function validateSlabs(slabs) {
  if (!Array.isArray(slabs) || slabs.length === 0) throw new Error("At least one slab is required");
  let prevTo = 0;
  slabs.forEach((s, i) => {
    const isLast = i === slabs.length - 1;
    if (s.to == null && !isLast) throw new Error(`Only the last slab can be open-ended ("and above")`);
    if (s.to != null && Number(s.to) <= prevTo) throw new Error(`Slab ${i + 1}'s "to" must be greater than the slab before it`);
    if (Number(s.rate) < 0 || Number(s.rate) > 1) throw new Error(`Slab ${i + 1}'s rate must be between 0 and 1 (a fraction, e.g. 0.35 for 35%)`);
    if (s.to != null) prevTo = Number(s.to);
  });
}

/**
 * Progressive slab incentive — the same way income tax bands work. `priorMonthlyNet` is how much
 * of this salesperson's net collections this calendar month already happened BEFORE this payment
 * (sum of earlier incentive_lines.net_amount for the same salesperson this month); this payment's
 * own netAmount then occupies the slice of the number line from `priorMonthlyNet` to
 * `priorMonthlyNet + netAmount`, split across whichever slabs that slice crosses. Returns a
 * breakdown so the Incentive panel can show exactly which slabs contributed what.
 */
function calcSlabIncentive({ priorMonthlyNet = 0, baseAmount, bankCharges = 0, otherCosts = 0, slabs }) {
  validateSlabs(slabs);
  const netAmount = netAmountOf({ baseAmount, bankCharges, otherCosts });
  const rangeStart = Math.max(0, priorMonthlyNet);
  const rangeEnd = rangeStart + Math.max(0, netAmount);

  const breakdown = [];
  let lowerBound = 0;
  let calculatedAmount = 0;
  for (const slab of slabs) {
    const upperBound = slab.to == null ? Infinity : Number(slab.to);
    const overlapStart = Math.max(rangeStart, lowerBound);
    const overlapEnd = Math.min(rangeEnd, upperBound);
    const portion = Math.max(0, overlapEnd - overlapStart);
    if (portion > 0) {
      const amount = round2(portion * Number(slab.rate));
      calculatedAmount = round2(calculatedAmount + amount);
      breakdown.push({ from: slab.from, to: slab.to, rate: Number(slab.rate), portion: round2(portion), amount });
    }
    lowerBound = upperBound;
    if (lowerBound >= rangeEnd) break;
  }

  const blendedRate = netAmount > 0 ? round2(calculatedAmount / netAmount) : 0;
  return { netAmount, rate: blendedRate, calculatedAmount, finalAmount: roundQar(calculatedAmount), breakdown };
}

module.exports = { netAmountOf, calcFlatIncentive, calcSlabIncentive, validateSlabs, round2, roundQar };
