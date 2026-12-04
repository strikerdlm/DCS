import assert from "node:assert/strict";
import test from "node:test";
import * as doppler from "../model/doppler.ts";

test("paired Doppler readout uses the last completed check and reconciles all 24 margins", () => {
  const { dopplerPairedAt, dopplerSeries } = doppler;
  assert.equal(typeof dopplerPairedAt, "function");
  assert.equal(dopplerPairedAt(0), null);
  assert.equal(dopplerPairedAt(14.999), null);
  assert.deepEqual(dopplerPairedAt(74.999), dopplerPairedAt(60));
  assert.notDeepEqual(dopplerPairedAt(75), dopplerPairedAt(60));
  for (const invalid of [-1, 121, Infinity, NaN])
    assert.throws(() => dopplerPairedAt(invalid), RangeError);
  for (let minute = 15; minute <= 120; minute += 15) {
    const contrasts = dopplerPairedAt(minute);
    assert.equal(contrasts.length, 3);
    for (const { restMin, point: p } of contrasts) {
      const totals = restMin.map((rest) =>
        dopplerSeries.find((s) => s.restMin === rest).points.find((v) => v.minute === minute).cumulative,
      );
      assert.deepEqual([p.both + p.firstOnly, p.both + p.secondOnly], totals);
      assert.equal(p.both + p.firstOnly + p.secondOnly + p.neither, p.denominator);
      assert.equal(p.differencePp, ((totals[0] - totals[1]) * 100) / p.denominator);
      if (minute === 120) {
        assert.ok(p.ci95Pp.lower >= -100 && p.ci95Pp.lower <= p.differencePp);
        assert.ok(p.ci95Pp.upper <= 100 && p.ci95Pp.upper >= p.differencePp);
      } else {
        assert.equal(p.ci95Pp, undefined);
      }
    }
  }
});
