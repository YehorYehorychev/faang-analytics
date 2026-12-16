// CS2 can report more damage than the victim had left. Follow every hurt
// event (including non-utility and world damage) in its original tick order.
export function healthLoss(
  health: number[],
  target: number,
  damage: number,
  after: number,
) {
  if (target < 0 || target >= health.length || !Number.isFinite(damage))
    return 0;
  const before = health[target];
  const taken = Math.min(before, Math.max(0, damage));
  health[target] = Number.isFinite(after)
    ? Math.min(before, Math.max(0, after))
    : before - taken;
  return taken;
}
