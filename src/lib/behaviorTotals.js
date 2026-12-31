/**
 * Totals over every place from a Lifelike visitors report: lines skipped,
 * left and switched, and the share leaving a line by minutes already waited.
 * Shared by the results panel and the downloads so both show the same numbers.
 */
export function behaviorTotals(life) {
  const totals = life.places.reduce(
    (t, p) => ({
      arrived: t.arrived + p.joined + p.balked,
      balked: t.balked + p.balked,
      reneged: t.reneged + p.reneged,
      switched: t.switched + p.switched,
    }),
    { arrived: 0, balked: 0, reneged: 0, switched: 0 },
  );
  const byWait = (life.places[0]?.byWait ?? []).map((bucket, b) => ({
    from: bucket.from,
    to: life.places[0].byWait[b + 1]?.from,
    reached: life.places.reduce((s, p) => s + p.byWait[b].reached, 0),
    left: life.places.reduce((s, p) => s + p.byWait[b].left, 0),
  }));
  return { ...totals, joined: totals.arrived - totals.balked, byWait };
}
