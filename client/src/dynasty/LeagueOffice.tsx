import { useState } from 'react';
import { needsSummary, squadOf } from '../../../shared/dynasty/owners.ts';
import { leagueStrengths } from '../../../shared/dynasty/strength.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { formatCr } from '../../../shared/money.ts';
import { Paddle } from '../ui.tsx';
import { Pager } from './Players.tsx';
import { PName, teamName, TX, txText } from './parts.tsx';

export function Franchises({ l, onTeam }: { l: League; onTeam: (id: string) => void }) {
  const { strengths } = leagueStrengths(l);
  const rows = Object.keys(l.teams).map(id => {
    const squad = squadOf(l, id);
    const salaries = squad.reduce((sum,p) => sum + p.contract!.salary,0);
    return { id, squad, salaries, purse:l.teams[id]!.purse, ...strengths[id]! };
  });
  const [sort, setSort] = useState<'overall' | 'salaries' | 'purse' | 'depth'>('overall');
  rows.sort((a,b) => b[sort]-a[sort] || a.id.localeCompare(b.id));
  return <>
    <div className="gm-tabs">
      {(['overall','salaries','purse','depth'] as const).map(key => <button key={key} aria-pressed={sort === key} onClick={() => setSort(key)}>
        {key[0]!.toUpperCase() + key.slice(1)}
      </button>)}
    </div>
    <div className="gm-data gm-scroll">
      <table className="stats">
        <thead><tr><th>Franchise</th><th>Ovr</th><th>Bat</th><th>Bowl</th><th>Depth</th><th>Squad</th><th title="Overseas">OS</th><th>Salaries</th><th>Purse</th><th>Needs</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.id} className={r.id === l.userTeam ? 'mine' : ''}>
          <td><button className="gm-team" onClick={() => onTeam(r.id)}><Paddle id={r.id} size="s"/>{teamName(r.id)}</button></td>
          <td>{r.overall.toFixed(1)}{r.complete ? '' : '*'}</td><td>{r.batting.toFixed(1)}</td><td>{r.bowling.toFixed(1)}</td>
          <td>{r.depth.toFixed(1)}</td><td>{r.squad.length}</td><td>{r.squad.filter(p => p.overseas).length}</td>
          <td>{formatCr(r.salaries)}</td><td>{formatCr(r.purse)}</td><td>{needsSummary(r.squad)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="muted">Open a franchise to see its squad and best XI. Salaries show the full annual value of current contracts.
      {rows.some(r => !r.complete) && ' * The projected XI has vacant places.'}</p>
  </>;
}

export function Transactions({ l, onPlayer }: { l: League; onPlayer: (id: string) => void }) {
  const [season,setSeason] = useState(l.season);
  const [team,setTeam] = useState('');
  const [type,setType] = useState('');
  const [query,setQuery] = useState('');
  const [page,setPage] = useState(0);
  const years = [...new Set(l.transactions.map(t => t.season))].sort((a,b) => b-a);
  const kinds = [...new Set(l.transactions.map(t => t.type))].sort();
  const rows = l.transactions.filter(t => (!season || t.season === season) && (!team || t.teamId === team) &&
    (!type || t.type === type) && l.players[t.playerId]!.name.toLowerCase().includes(query.trim().toLowerCase())).reverse();
  const size = 25;
  return <>
    <div className="gm-filters" onChange={() => setPage(0)}>
      <input type="search" aria-label="Player name" placeholder="Find a player" value={query} onChange={e => setQuery(e.target.value)}/>
      <select aria-label="Season" value={season} onChange={e => setSeason(+e.target.value)}>
        <option value="0">All seasons</option>{years.map(y => <option key={y}>{y}</option>)}
      </select>
      <select aria-label="Team" value={team} onChange={e => setTeam(e.target.value)}>
        <option value="">All teams</option>{Object.keys(l.teams).sort().map(id => <option key={id} value={id}>{teamName(id)}</option>)}
      </select>
      <select aria-label="Move" value={type} onChange={e => setType(e.target.value)}>
        <option value="">All moves</option>{kinds.map(k => <option key={k} value={k}>{TX[k]}</option>)}
      </select>
    </div>
    <ul className="gm-ledger">{rows.slice(page*size,(page+1)*size).map((t,i) =>
      <li key={i}><small>{t.season}</small><PName p={l.players[t.playerId]!} onOpen={onPlayer}/><span>{txText(t)}</span></li>)}</ul>
    <Pager page={page} size={size} count={rows.length} change={setPage}/>
  </>;
}
