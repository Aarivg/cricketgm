import type { League } from './types.ts';
import { tour, tours } from './tours.ts';
export function ledger(l: League, year: number) {
  const rows: string[][] = [];
  function add(date: string, league: string, name: string, kind: string, team: string, detail: string) {
    rows.push([date, league, name, kind, team, detail]);
  }
  for (const t of l.transactions.filter((x) => x.season === year))
    add(
      t.note?.match(/\d{4}-\d\d-\d\d/)?.[0] ?? String(year),
      'IPL',
      l.players[t.playerId]?.name ?? t.playerId,
      t.type,
      t.teamId ?? '—',
      [t.note, t.amount && t.amount + ' lakh'].filter(Boolean).join(' · '),
    );
  for (const h of l.hirings ?? [])
    if (h.season === year) add(String(year), 'Staff', h.name, h.role, h.team, h.pay + ' lakh through ' + h.until);
  for (const m of l.affiliate?.moves ?? [])
    if (m.season === year) {
      const date = (fraction: number) =>
        l.season === year
          ? (l.fixtures[Math.floor(fraction * l.fixtures.length)]?.date ?? String(year))
          : String(year);
      add(date(m.start), 'Affiliate', m.name, m.kind, l.affiliate!.club, m.duty ?? '');
      if (m.end !== undefined)
        add(date(m.end), 'Affiliate', m.name, 'Recall', l.affiliate!.club, (m.penalty ?? 0) + ' lakh');
    }
  for (const m of l.affiliate?.rivals ?? [])
    if (m.year === year)
      add(String(year), 'Affiliate', m.name, m.end === undefined ? 'Loan' : 'Returned', m.club, m.team);
  if (year >= 2027)
    tours.forEach((t, i) => {
      const x = tour(i, l.seed, year, 0, l.affiliate);
      for (const m of x.transfers)
        add(x.games[0]!.date!, t, m.name, 'Transfer', m.to, m.from + ' · ' + (m.fee ?? 0) + ' lakh');
      if (l.affiliate?.index === i)
        for (const [id, q] of Object.entries(l.rights ?? {}))
          if (q.year === year)
            add(
              String(year),
              t,
              x.roster.find((p) => p.id === id)?.name ?? id,
              'Negotiation',
              q.rival ?? l.affiliate.owner,
              'Round ' + q.round + ' · ' + q.ask + ' lakh',
            );
    });
  return rows.sort((a, b) => b[0]!.localeCompare(a[0]!));
}
