import { usePageState } from './useLeaguePage.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';
import { useState } from 'react';
import { overall } from '../../../shared/dynasty/lineup.ts';
export function ScoutSearch(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const key = 'cricketgm:queries:' + l.id;
  const [q, set] = usePageState('ScoutSearch.q', { text: '', role: 'Any', age: 45, min: 0, free: false, sort: 3, desc: true });
  const [saved, S] = useState<(typeof q)[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '[]');
    } catch {
      return [];
    }
  });
  function save(v: typeof saved) {
    S(v);
    localStorage.setItem(key, JSON.stringify(v));
  }
  const headers = ['Player', 'Role', 'Age', 'OVR', 'Bat', 'Bowl', 'Country', 'Club'];
  const rows = Object.values(l.players)
    .filter(
      (p) =>
        !p.retired &&
        p.origin !== 'prospect' &&
        p.age <= q.age &&
        overall(p) >= q.min &&
        (!q.free || !p.contract) &&
        (q.role === 'Any' || q.role === p.role) &&
        (p.name + ' ' + (p.country ?? '')).toLowerCase().includes(q.text.toLowerCase()),
    )
    .map((p) => ({
      p,
      line: [p.name, p.role, p.age, overall(p), p.bat, p.bowl, p.country ?? '', p.contract?.teamId ?? 'Unsigned'],
    }))
    .sort(
      (a, b) =>
        (q.desc ? -1 : 1) * String(a.line[q.sort]).localeCompare(String(b.line[q.sort]), 'en', { numeric: true }),
    );
  const csv = [headers, ...rows.map((r) => r.line)]
    .map((row) => row.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(','))
    .join('\n');
  return (
    <section className="gm-panel">
      <h2>Scouting searches</h2>
      <div className="gm-filters">
        <input
          aria-label="Player or country"
          placeholder="Player or country"
          value={q.text}
          onChange={(e) => set({ ...q, text: e.target.value })}
        />
        <select aria-label="Role" value={q.role} onChange={(e) => set({ ...q, role: e.target.value })}>
          {['Any', 'BAT', 'WK', 'AR', 'SPIN', 'PACE'].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <label>
          Max age <input type="number" value={q.age} onChange={(e) => set({ ...q, age: +e.target.value })} />
        </label>
        <label>
          Minimum OVR <input type="number" value={q.min} onChange={(e) => set({ ...q, min: +e.target.value })} />
        </label>
        <label>
          <input type="checkbox" checked={q.free} onChange={(e) => set({ ...q, free: e.target.checked })} />{' '}
          Unsigned
        </label>
        <select aria-label="Order by" value={q.sort} onChange={(e) => set({ ...q, sort: +e.target.value })}>
          {headers.map((s, i) => (
            <option key={s} value={i}>
              {s}
            </option>
          ))}
        </select>
        <button className="btn btn-line" onClick={() => set({ ...q, desc: !q.desc })}>
          {q.desc ? 'Descending' : 'Ascending'}
        </button>
        <button className="btn btn-line" onClick={() => save([q, ...saved].slice(0, 12))}>
          Save search
        </button>
        <a href={'data:text/csv;charset=utf-8,' + encodeURIComponent(csv)} download="scouting.csv">
          CSV · {rows.length}
        </a>
      </div>
      {saved.map((s, i) => (
        <span key={i}>
          <button className="btn btn-line" onClick={() => set(s)}>
            {s.text} {s.role} ≤{s.age} · {s.min}+
          </button>
          <button
            className="linkish"
            aria-label="Remove search"
            onClick={() => save(saved.filter((x) => x !== s))}
          >
            ×
          </button>
        </span>
      ))}
      <Grid
        headers={headers}
        rows={rows.map(({ p, line }) => [<PName p={p} onOpen={props.onPlayer} />, ...line.slice(1)])}
      />
    </section>
  );
}
