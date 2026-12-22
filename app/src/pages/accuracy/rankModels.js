/**
 * Every model whose eleven was logged this gameweek, highest score first.
 *
 * Gameweeks scored before per-model logging have one eleven, so there is no
 * contest and this returns an empty list. Tied models share a place, so two
 * on 93 are both first and the next model is third.
 */
export function rankModels(models) {
  const scored = Object.entries(models ?? {})
    .filter(([, m]) => Number.isFinite(m?.xi?.points))
    .map(([id, m]) => ({ id, points: m.xi.points }))
    .sort((a, b) => b.points - a.points);
  if (scored.length < 2) return [];
  return scored.map((m) => ({ ...m, place: 1 + scored.filter((o) => o.points > m.points).length }));
}
