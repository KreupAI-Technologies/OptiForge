/**
 * Labour cost of logged hours: each person's hourly rate on the project,
 * else the company default. Hours with neither are counted as unpriced
 * rather than costed at an invented rate.
 */
export function laborCost(
  logs: { userId: string; hours: number }[],
  rateByUser: Map<string, number>,
  defaultRate: number,
): { cost: number; unpricedHours: number } {
  let cost = 0;
  let unpricedHours = 0;
  for (const log of logs) {
    const rate = rateByUser.get(log.userId) ?? defaultRate;
    if (rate > 0) cost += log.hours * rate;
    else unpricedHours += log.hours;
  }
  return { cost: Math.round(cost * 100) / 100, unpricedHours };
}
