// Point-buy sums and suggestions.
import { POINT_BUY as PB } from './rules.js';

export const modOf = score => Math.floor((score - 10) / 2);
export const spent = scores => scores.reduce((n, s) => n + PB.cost[s], 0);
// The best spread, dealt out in order of importance. order: ability ids, most important first.
export const suggest = order => Object.fromEntries(order.map((id, i) => [id, PB.spread[i]]));
// The next buy worth making: {id, up, cost, mod}, or {left} when no buy raises a modifier.
export function advice({ scores, bonus, order, left }) {
  if (!order.length) return null;
  for (const id of order) {
    const now = modOf(scores[id] + Number(bonus[id] || 0));
    for (let up = scores[id] + 1; up <= PB.max; up++) {
      const cost = PB.cost[up] - PB.cost[scores[id]], mod = modOf(up + Number(bonus[id] || 0));
      if (cost > left) break;
      if (mod > now) return { id, up, cost, mod };
    }
  }
  return { left };
}
