import type { League } from './types.ts';
import { RuleError } from './league.ts';
import { roll } from '../rng.ts';
export function commercial(l: League, id: string) {
  const contract = l.business?.[id],
    capacity = contract?.capacity ?? 25000;
  const matches = l.fixtures.filter((f) => f.result && [f.home, f.away].includes(id)),
    wins = matches.filter((f) => f.result!.winner === id).length;
  const sponsor =
    contract?.year === l.season
      ? contract.fee + wins * contract.bonus
      : id === l.userTeam
        ? 0
        : 100 + Math.floor(roll(id + l.seed + l.season) * 150) + 15 * wins;
  const payroll = Object.values(l.players).reduce(
    (sum, p) => sum + (p.contract?.teamId === id ? p.contract.salary : 0),
    0,
  );
  const home = matches.filter((f) => f.home === id);
  const price = id === l.userTeam ? (l.ticket ?? 800) : 800;
  const fans = id === l.userTeam ? l.career.fans : 40 + Math.floor(roll(l.seed + id) * 31);
  const turnout = home.map((f) => {
    const prior = matches.filter((m) => m.date < f.date).slice(-5);
    const form = prior.filter((m) => m.result?.winner === id).length / Math.max(1, prior.length);
    const weekend = [0, 6].includes(new Date(f.date).getUTCDay());
    const demand =
      25000 *
      (0.52 + fans / 200 + form * 0.22 + (weekend ? 0.1 : 0) + (f.stage === 'league' ? 0 : 0.22)) *
      (800 / price) ** 1.3;
    return Math.min(capacity, Math.round(demand));
  });
  const attendance = Math.round(turnout.reduce((a, b) => a + b, 0) / Math.max(1, home.length));
  const tickets = turnout.reduce((sum, x) => sum + Math.round((x * price) / 100000), 0);
  const overhead = (Math.ceil(capacity / 200) * matches.length) / 10;
  return {
    capacity,
    attendance,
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
