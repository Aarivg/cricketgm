import type { League } from './types.ts';
import { RuleError } from './league.ts';
import { roll } from '../rng.ts';
export function commercial(l: League, id: string) {
  const contract = l.business?.[id],
    capacity = contract?.capacity ?? 25000;
  const matches = l.fixtures.filter((f) => f.result && [f.home, f.away].includes(id)),
    wins = matches.filter((f) => f.result!.winner === id).length;
  const sponsor = contract?.year === l.season ? contract.fee + wins * contract.bonus : 0;
  const payroll = Object.values(l.players).reduce(
    (sum, p) => sum + (p.contract?.teamId === id ? p.contract.salary : 0),
    0,
  );
  const tickets =
    (matches.filter((f) => f.home === id).length * capacity * (id === l.userTeam ? (l.ticket ?? 800) : 800)) /
    100000;
  const overhead = (Math.ceil(capacity / 200) * matches.length) / 10;
  return {
    capacity,
    sponsor,
    wins,
    payroll,
    tickets,
    overhead,
    net: Math.round(tickets + sponsor + 11200 + wins * 170 - overhead - payroll),
  };
}
export function commercialDeal(l: League, amount: number, bonus: number) {
  if (l.fixtures.some((f) => f.result) || !Number.isInteger(amount) || amount < 0 || ![0, 15, 30].includes(bonus))
    throw new RuleError('Commercial window closed');
  const id = l.userTeam,
    old = l.business?.[id];
  if (old?.year === l.season && amount > 0) throw new RuleError('Already signed');
  if (amount + bonus * 7 > 180 + l.career.fans * 3)
    throw new RuleError(
      'Counteroffer · ₹' + Math.max(0, 180 + l.career.fans * 3 - bonus * 7) + ' lakh guaranteed',
    );
  const cost = amount ? 0 : 400;
  if (cost > l.career.budget || (!amount && (old?.capacity ?? 25000) >= 60000))
    throw new RuleError('Expansion unavailable');
  const business = { ...l.business };
  for (const t of Object.keys(l.teams)) {
    const q = business[t],
      capacity = (q?.capacity ?? 25000) + (id === t && !amount ? 5000 : 0);
    business[t] =
      t === id
        ? amount
          ? { capacity, year: l.season, fee: amount, bonus }
          : { capacity, year: q?.year ?? 0, fee: q?.fee ?? 0, bonus: q?.bonus ?? 0 }
        : { capacity, year: l.season, fee: 100 + Math.floor(roll(t + l.seed + l.season) * 150), bonus: 15 };
  }
  return {
    ...l,
    revision: l.revision + 1,
    business,
    career: { ...l.career, budget: l.career.budget - cost, spent: l.career.spent + cost },
  };
}
