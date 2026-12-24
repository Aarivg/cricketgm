import { Mentions, TeamLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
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
  const [sort, setSort] = usePageState<'overall' | 'salaries' | 'purse' | 'depth'>('LeagueOffice.sort', 'salaries');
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
          <td><TeamLink id={r.id} className="gm-team" onClick={() => onTeam(r.id)}><Paddle id={r.id} size="s"/>{teamName(r.id)}</TeamLink></td>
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
  const [season,setSeason] = usePageState('LeagueOffice.season', l.season);
  const [team,setTeam] = usePageState('LeagueOffice.team', '');
  const [type,setType] = usePageState('LeagueOffice.type', '');
  const [query,setQuery] = usePageState('LeagueOffice.query', '');
  const [page,setPage] = usePageState('LeagueOffice.page', 0);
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
      <li key={i}><small>{t.season}</small><PName p={l.players[t.playerId]!} onOpen={onPlayer}/><span><Mentions>{txText(t)}</Mentions></span></li>)}</ul>
    <Pager page={page} size={size} count={rows.length} change={setPage}/>
  </>;
}

/** Each completed fixture contributes its two recorded innings once. */
export function TeamStats({ l, onTeam }: { l: League; onTeam: (id: string) => void }) {
  const [bat,setBat] = usePageState('LeagueOffice.bat', true);
  const [stage,setStage] = usePageState('LeagueOffice.stage', 'Regular season');
  const [sort,setSort] = usePageState('LeagueOffice.sort', { column:0, asc:false });
  const played = l.fixtures.filter(f => f.result && (stage === 'All matches' || (stage === 'Playoffs') === (f.stage !== 'league')));
  const labels = ['M', 'Runs', 'Wkts', '4s', '6s', 'Extras', bat ? 'Run rate' : 'Economy', 'Powerplay', 'Middle', 'Death'];
  const rows = Object.keys(l.teams).map(id => {
    const innings = played.filter(f => f.home === id || f.away === id)
      .map(f => f.result!.innings.find(i => (i.teamId === id) === bat)!);
    const sum = (field: 'runs' | 'wkts' | 'extras' | 'balls') => innings.reduce((n,i) => n+i[field],0);
    const boundaries = (key: 'f'|'s') => innings.reduce((n,i) => n + i.bat.reduce((a,b) => a+b[key],0),0);
    const rate = (runs:number,balls:number) => balls ? 6*runs/balls : null;
    const phaseRate = (index:number) => rate(innings.reduce((n,i) => n+(i.phases[index]?.runs ?? 0),0),
      innings.reduce((n,i) => n+(i.phases[index]?.balls ?? 0),0));
    return { id, cells:[innings.length, sum('runs'), sum('wkts'), boundaries('f'), boundaries('s'), sum('extras'),
      rate(sum('runs'),sum('balls')),phaseRate(0),phaseRate(1),phaseRate(2)] };
  }).sort((a,b) => {
    const x = a.cells[sort.column], y = b.cells[sort.column];
    if (x == null || y == null) return Number(x == null)-Number(y == null);
    return (sort.asc ? x-y : y-x) || a.id.localeCompare(b.id);
  });
  return <>
    <div className="gm-tabs">
      <button aria-pressed={bat} onClick={() => setBat(true)}>Batting</button>
      <button aria-pressed={!bat} onClick={() => setBat(false)}>Bowling</button>
    </div>
    <div className="gm-filters">
      <select aria-label="Stage" value={stage} onChange={e => setStage(e.target.value)}>
        {['Regular season','Playoffs','All matches'].map(s => <option key={s}>{s}</option>)}
      </select>
      <span className="muted">{l.season} · {played.length} completed matches</span>
    </div>
    {played.length ? <div className="gm-scroll gm-data">
      <table className="stats"><thead><tr><th>Franchise</th>
        {labels.map((label,i) => <th key={label} aria-sort={sort.column !== i ? 'none' : sort.asc ? 'ascending' : 'descending'}>
          <button onClick={() => setSort({ column:i, asc:sort.column === i ? !sort.asc : !bat && i >= 6 })}>
            {label}{sort.column === i && (sort.asc ? ' ↑' : ' ↓')}
          </button>
        </th>)}</tr></thead>
        <tbody>{rows.map(({id,cells}) => <tr key={id} className={id === l.userTeam ? 'mine' : ''}>
          <td><TeamLink id={id} className="gm-team" onClick={() => onTeam(id)}><Paddle id={id} size="s"/>{teamName(id)}</TeamLink></td>
          {cells.map((v,i) => <td key={i} className={sort.column === i ? 'sorted' : ''}>{v === null ? '—' : i >= 6 ? v.toFixed(2) : v}</td>)}
        </tr>)}</tbody></table>
    </div> : <p>No matches completed in this stage.</p>}
    <p className="muted">{bat ? 'Runs scored and wickets lost.' : 'Runs conceded including extras and opposition wickets lost.'} Phase columns show runs per over using actual balls played. Super Overs are excluded.</p>
  </>;
}
