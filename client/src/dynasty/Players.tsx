import { Mentions, PlayerLink, TeamLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import {Jersey} from './Jersey.tsx'
import { happiness } from '../../../shared/dynasty/morale.ts';
import { projection } from '../../../shared/dynasty/potential.ts';
import { freeAgentMarket } from '../../../shared/dynasty/freeAgents.ts';
import { purseEffect, nextFixture, lineupFor, subsFor, table } from '../../../shared/dynasty/league.ts';
import { squadOf } from '../../../shared/dynasty/owners.ts';
import { moved, tradeOpen } from '../../../shared/dynasty/trades.ts';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { playerTotals } from '../../../shared/dynasty/clubStats.ts';
import { isAvailable, overall } from '../../../shared/dynasty/lineup.ts';
import type { DPlayer, League } from '../../../shared/dynasty/types.ts';
import { formatCr } from '../../../shared/money.ts';
import { ROLES, ROLE_LABEL } from '../../../shared/types.ts';
import { Dialog } from '../ui.tsx';
import type { DynastyGame } from './game.ts';
import { formWord, overs, PName, teamName } from './parts.tsx';

const views = ['Bios', 'Overview', 'Ratings', 'Contracts', 'Batting', 'Bowling'] as const;
type View = typeof views[number];
type Row = { p: DPlayer; stats: ReturnType<typeof playerTotals> };
type Column = {
  label: string; value: (row: Row) => number | string | null;
  title?: string; format?: (n: number) => string;
};
const ratio = (x: number, y: number) => y ? x / y : null;
const fixed = (n: number) => n.toFixed(2);
const skills: Column[] = [
  { label: 'Ovr', title: 'Overall', value: ({p}) => overall(p) },
  { label: 'Bat', title: 'Batting', value: ({p}) => Math.round(p.bat) },
  { label: 'Bowl', title: 'Bowling', value: ({p}) => Math.round(p.bowl) || null },
  { label: 'PP', title: 'Powerplay hitting', value: ({p}) => Math.round(p.profile.skills.powerplay) || null },
  { label: 'v Pace', value: ({p}) => Math.round(p.profile.skills.pace) || null },
  { label: 'v Spin', value: ({p}) => Math.round(p.profile.skills.spin) || null },
  { label: 'Death', title: 'Death bowling', value: ({p}) => Math.round(p.profile.skills.death) || null },
  { label: 'Form', value: ({p}) => p.form, format: formWord },
];
const contracts: Column[] = [
  skills[0]!,
  { label: 'Salary', value: ({p}) => p.contract?.salary ?? null, format: formatCr },
  { label: 'Until', value: ({p}) => p.contract?.until ?? null },
  { label: 'Via', value: ({p}) => p.contract?.via ?? null },
  { label: 'Base', title: 'Base price', value: ({p}) => p.basePrice || null, format: formatCr },
  { label: 'Injury', value: ({p}) => p.injury?.what ?? null },
];
const matches: Column = { label: 'M', title: 'Matches', value: ({stats:s}) => s.matches };
const batting: Column[] = [
  matches, { label:'Runs', value: ({stats:s}) => s.runs },
  { label:'Balls', value: ({stats:s}) => s.balls },
  { label:'Avg', title:'Batting average', value: ({stats:s}) => ratio(s.runs,s.outs), format:fixed },
  { label:'SR', title:'Strike rate', value: ({stats:s}) => ratio(s.runs*100,s.balls), format:fixed },
  { label:'HS', title:'High score', value: ({stats:s}) => s.high },
  { label:'4s', value: ({stats:s}) => s.fours }, { label:'6s', value: ({stats:s}) => s.sixes },
];
const bowling: Column[] = [
  matches, { label:'Wkts', title:'Wickets', value: ({stats:s}) => s.wickets },
  { label:'Overs', value: ({stats:s}) => s.bowled, format:overs },
  { label:'Runs', title:'Runs conceded', value: ({stats:s}) => s.conceded },
  { label:'Econ', title:'Economy', value: ({stats:s}) => ratio(6*s.conceded,s.bowled), format:fixed },
  { label:'Avg', title:'Bowling average', value: ({stats:s}) => ratio(s.conceded,s.wickets), format:fixed },
  { label:'SR', title:'Balls per wicket', value: ({stats:s}) => ratio(s.bowled,s.wickets), format:fixed },
];
const bios: Column[] = [
  { label:'Nation', value:({p}) => p.country || (p.overseas ? 'Overseas' : 'India') },
  { label:'Joined', value:({p}) => p.joined },
  { label:'Style', value:({p}) => p.bowlStyle ?? null },
  { label:'Seasons', value:({p}) => p.seasons.length },
  { label:'Matches', value:({p}) => p.seasons.reduce((m,s) => m+s.m,0) },
  { label:'Injuries', value:({p}) => p.profile.injuries.length },
];
const change: Column = {
  label: 'Δ Ovr', title: 'Overall change at the last season review',
  value: ({p}) => {
    const last = p.progress.at(-1);
    return last ? last.to - last.from : null;
  },
  format: n => n > 0 ? '+' + n : String(n),
};
const byView = { Bios:bios, Overview: [skills[0]!, change,contracts[1]!, contracts[2]!, matches, batting[1]!, bowling[1]!, skills[7]!], Ratings: [skills[0]!, change, ...skills.slice(1)], Contracts: contracts, Batting: batting, Bowling: bowling };
function show(c: Column, r: Row) {
  const value = c.value(r);
  return typeof value === 'number' && c.format ? c.format(value) : value ?? '—';
}

export function Pager({ page, size, count, change }: { page: number; size: number; count: number; change: (page: number) => void }) {
  return <div className="gm-pager">
    <span>{count ? (page * size + 1) + '–' + Math.min((page+1) * size, count) + ' of ' + count : 'No results'}</span>
    <button className="btn btn-line" disabled={page === 0} onClick={() => change(page-1)}>Previous</button>
    <button className="btn btn-line" disabled={(page+1)*size >= count} onClick={() => change(page+1)}>Next</button>
  </div>;
}
const pageSize = 30;
export type PlayerPage = 'roster' | 'players' | 'shortlist' | 'numbers' | 'contracts' | 'compare' | 'advanced' | 'unsigned' | 'bios';
function TeamSummary({ l, team, editXI }: { l: League; team: string; editXI: () => void }) {
  const squad = squadOf(l, team);
  const row = table(l).find(r => r.teamId === team);
  const preview = l.phase === 'offseason' && team === l.userTeam ? purseEffect(l,team,l.decisions) : null;
  const payroll = squad.reduce((sum,p) => sum + p.contract!.salary,0);
  const active = l.phase === 'season' || l.phase === 'playoffs';
  return <div className="roster-overview">
    <div><TeamLink id={team} className="club-badge"><Jersey id={team}/></TeamLink><strong><TeamLink id={team}>{teamName(team)}</TeamLink></strong></div>
    {row && row.played > 0 && <span>{row.wins}–{row.losses} · #{row.rank}</span>}
    <span>Squad <b>{squad.length}/{l.rules.squad.max}</b></span>
    <span>Overseas <b>{squad.filter(p => p.overseas).length}/{l.rules.squad.maxOverseas}</b></span>
    <span>{preview ? 'Projected payroll' : 'Payroll'} <b>{formatCr(preview?.debit ?? payroll)}</b></span>
    <span>{preview ? 'Auction purse' : 'Purse'} <b>{formatCr(preview?.after ?? l.teams[team]!.purse)}</b></span>
    {active && team === l.userTeam && <button className="btn btn-line" onClick={editXI}>Edit XI</button>}
  </div>;
}

export function Players({ l, game, start, onPlayer, tradeFor, editXI }: {
  tradeFor: (id: string) => void; editXI: () => void;
  l: League; game: DynastyGame; start: PlayerPage; onPlayer: (id: string) => void;
}) {
  const [mode, setMode] = usePageState<View>('Players.mode', start === 'bios' ? 'Bios' : start === 'roster' ? 'Overview' : start === 'numbers' ? 'Batting' : start === 'contracts' ? 'Contracts' : 'Ratings');
  const [team, setTeam] = usePageState('Players.team', start === 'roster' || start === 'contracts' ? l.userTeam : '');
  const [year, setYear] = usePageState('Players.year', l.season);
  const [q, setQ] = usePageState('Players.q', '');
  const [age,setAge] = usePageState('Players.age', '');
  const [rating,setRating] = usePageState('Players.rating', '');
  const [salary,setSalary] = usePageState('Players.salary', '');
  const [country,setCountry] = usePageState('Players.country', '');
  const [role, setRole] = usePageState('Players.role', '');
  const [filter, setFilter] = usePageState('Players.filter', '');
  const [index, setIndex] = usePageState('Players.index', 0);
  const [sort, setSort] = usePageState('Players.sort', { key:'', desc:true });
  const [picked, setPicked] = usePageState<string[]>('Players.picked', []);
  const [comparing, setComparing] = useState(false);
  const [availableOnly,setAvailableOnly]=usePageState('Players.availableOnly', false);
  const [offer,setOffer]=useState<{p:DPlayer;salary:number}>();
  const free=start==='unsigned';
  const market=free ? freeAgentMarket(l) : null;
  const stats = mode === 'Batting' || mode === 'Bowling';
  const shortlist = new Set(l.shortlist);
  const years = [...new Set([l.season, ...l.history.map(h => h.season)])].sort((a,b) => b-a);
  const overview = mode === 'Overview';
  const showTrade = !free && !stats && tradeOpen(l,l.userTeam) && Object.keys(l.teams).some(id => id !== l.userTeam && tradeOpen(l,id));
  const next = l.fixtures.find(f => !f.result && [f.home,f.away].includes(team));
  const xi = next ? lineupFor(l,team,next.date).ids : [];
  const subs = next ? subsFor(l,team,xi,next.date) : [];
  const selection: Column = {
    label: 'XI', title: 'Next match selection',
    value: ({p}) => xi.includes(p.id) ? xi.indexOf(p.id) + 1 : subs.includes(p.id) ? 12 : 13,
    format: n => n === 13 ? 'Bench' : n === 12 ? 'Sub' : String(n),
  };
  const club: Column = { label:'Team', value: ({p,stats:s}) => stats ? s.clubs : p.contract?.teamId ?? (p.retired ? 'Retired' : 'Unsigned') };
  const retention = l.phase === 'offseason' && team === l.userTeam && l.decisions.retain.length
    ? new Map(purseEffect(l,team,l.decisions).kept.map(x => [x.playerId,x.cost])) : null;
  const cols: Column[] = [
    { label:'Player', value: ({p}) => p.name },
    market?.open ? {label:'Cost',value:({p})=>market.quote(p).salary,format:n=>formatCr(Number(n))} : overview && next ? selection : club,
    { label:'Role', value: ({p}) => p.role },
    ...(!stats ? [{ label:'Age', title:'Estimated age', value: ({p}: Row) => p.age }] : []),
    ...(overview&&!next ? [{label:'Mood', title:'Player happiness out of 100',value:({p}:Row)=>happiness(l,p)?.score??null}] : []),
    ...(retention && (overview || mode === 'Contracts') ? [{
      label: 'Retention', value: ({p}: Row) => retention.get(p.id) ?? null, format: formatCr,
    }] : []),
    ...byView[mode].flatMap(c => c.label === 'Ovr' ? [c, {
      label:'Pot', title:'Projected peak overall · 75th percentile',
      value: ({p}:Row) => p.retired ? null : projection(l,p).pot,
    }] : [c]),
  ];
  const sortCol = cols.find(c => c.label === sort.key) ?? (overview && next ? selection : byView[mode][mode === 'Ratings' || overview ? 0 : 1]!);
  const descending = sort.key ? sort.desc : sortCol !== selection;
  const pool = useMemo(() => Object.values(l.players).map(p => ({ p, stats: playerTotals(p,stats ? year : l.season,(stats || overview) && l.teams[team] ? team : '') })), [l.players, l.season, year, team, stats, overview]);
  const rows = pool.filter(({p,stats:s}) => {
    if (free && (p.retired || p.contract || p.origin==='prospect' || (market?.open && availableOnly && market.quote(p).issue))) return false;
    if (start === 'advanced' && ((age && p.age > +age) || (rating && overall(p) < +rating) ||
      (salary && (p.contract?.salary ?? p.basePrice) > +salary * 100) ||
      (country && !(p.country || (p.overseas ? 'Overseas' : 'India')).toLowerCase().includes(country.trim().toLowerCase())))) return false;
    if (start === 'shortlist' && !shortlist.has(p.id)) return false;
    if (role && p.role !== role || !p.name.toLowerCase().includes(q.trim().toLowerCase())) return false;
    if (filter === 'Domestic' && p.overseas || filter === 'Overseas' && !p.overseas ||
      filter === 'Under 25' && p.age >= 25 || filter === 'Injured' && !p.injury) return false;
    if (stats) return mode === 'Bowling' ? !!s.bowled : !!s.matches;
    if (team === 'unsigned') return !p.retired && !p.contract;
    if (team === 'retired') return !!p.retired;
    if (team) return p.contract?.teamId === team;
    return start === 'shortlist' || !p.retired;
  }).sort((a,b) => {
    if (market?.open && !sort.key) {
      const eligibility=Number(!!market.quote(a.p).issue)-Number(!!market.quote(b.p).issue);
      if (eligibility) return eligibility;
    }
    const x = sortCol.value(a), y = sortCol.value(b);
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    const diff = typeof x === 'number' && typeof y === 'number' ? x-y : String(x).localeCompare(String(y));
    return (descending ? -diff : diff) || (sortCol === selection ? overall(b.p)-overall(a.p) : 0) || a.p.name.localeCompare(b.p.name);
  });
  const page = Math.min(index, Math.max(0,Math.ceil(rows.length/pageSize)-1));
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (scroller.current) scroller.current.scrollTop = 0; }, [page, mode, year, team, q, role, filter, sort, age, rating, salary, country]);
  const selected = picked.map(id => ({ p:l.players[id]!, stats:playerTotals(l.players[id]!) }));
  return <>
    {start === 'roster' && l.teams[team] && <TeamSummary l={l} team={team} editXI={editXI}/>}
    {market && (market.open ? <>
      <div className="roster-overview">
        <span>Purse <b>{formatCr(market.purse)}</b></span>
        <span>Open slots <b>{market.slots}</b></span>
        <span>Overseas slots <b>{market.overseasSlots}</b></span>
        <span>Matches left <b>{market.remaining}</b></span>
      </div>
      <p className="muted">Eligible players appear first by default. Cost covers the rest of this season, including playoffs. Mid-season signings cannot be traded.</p>
      <label className="check"><input type="checkbox" checked={availableOnly} onChange={e=>{setAvailableOnly(e.target.checked);setIndex(0);}}/>Show only players I can sign</label>
    </> : <p>Signings open during the regular season until your last league match. Star a player to track him on your watch list.</p>)}
    {offer && market && <Dialog title={'Sign '+offer.p.name+'?'} onClose={()=>setOffer(undefined)}>
      <p>{offer.p.role} · {overall(offer.p)} Ovr · {offer.p.overseas?'Overseas':'Domestic'} · Through {l.season}</p>
      <p>Pay <strong>{formatCr(offer.salary)}</strong> from the purse. You’ll have {formatCr(market.purse-offer.salary)} and {market.slots-1} squad slots left.</p>
      <p className="muted">Your saved XI stays intact. Automatic selection can pick this player immediately.</p>
      <div className="gm-filters">
        <button className="btn btn-main" disabled={game.view.busy || !!market.quote(offer.p).issue} onClick={()=>{if(game.signAgent(offer.p.id,offer.salary)) setOffer(undefined);}}>Confirm signing</button>
        <button className="btn btn-line" onClick={()=>setOffer(undefined)}>Cancel</button>
      </div>
    </Dialog>}
    {start === 'compare' && <p>Check two or three players below. Your selections stay checked while you change teams or search for a name.</p>}
    <div className="gm-filters player-filters" onChange={() => setIndex(0)}>
      <select aria-label="Table view" value={mode} onChange={e=>{
        setMode(e.target.value as View); setSort({key:'',desc:true});setIndex(0)
        if (!l.teams[team]) setTeam('');
      }}>{views.filter(v => !(start==='roster'&&v==='Contracts') && (v !== 'Overview' || start === 'roster') && (start !== 'unsigned' || v === 'Ratings' || v === 'Contracts' || v === 'Bios')).map(v=><option key={v}>{v}</option>)}</select>
      <input type="search" placeholder="Find a player" aria-label="Find a player" value={q} onChange={e => setQ(e.target.value)}/>
      {stats && <select aria-label="Season" value={year} onChange={e => setYear(+e.target.value)}>
        {years.map(y => <option key={y}>{y}</option>)}<option value="0">Career</option>
      </select>}
      {start !== 'unsigned' && <select aria-label="Team" value={team} onChange={e => setTeam(e.target.value)}>
        <option value="">{stats || start === 'shortlist' ? 'All teams' : 'All active players'}</option>
        {!stats && <><option value="unsigned">Unsigned</option><option value="retired">Retired</option></>}
        {Object.keys(l.teams).sort().map(id => <option key={id} value={id}>{teamName(id)}</option>)}
      </select>}
      {start === 'advanced' && <>
        <label className="field">Maximum age<input type="number" min="0" value={age} onChange={e=>setAge(e.target.value)}/></label>
        <label className="field">Minimum rating<input type="number" min="0" max="100" value={rating} onChange={e=>setRating(e.target.value)}/></label>
        <label className="field">Max salary or base (₹ Cr)<input type="number" min="0" step=".1" value={salary} onChange={e=>setSalary(e.target.value)}/></label>
        <label className="field">Country<input value={country} onChange={e=>setCountry(e.target.value)}/></label>
      </>}
      <select aria-label="Role" value={role} onChange={e => setRole(e.target.value)}>
        <option value="">All roles</option>{ROLES.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
      </select>
      <select aria-label="Player filter" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">All players</option>{['Domestic','Overseas','Under 25','Injured'].map(f => <option key={f}>{f}</option>)}
      </select>
    </div>
    <div className="gm-selection" hidden={start==='roster'&&!picked.length}>
      <button className="btn btn-line" disabled={picked.length < 2} onClick={() => setComparing(true)}>Compare ({picked.length}/3)</button>
      {picked.map(id => <span key={id}><PlayerLink id={id}>{l.players[id]!.name}</PlayerLink> <button aria-label={'Remove '+l.players[id]!.name} className="linkish" onClick={() => setPicked(picked.filter(x => x !== id))}>×</button></span>)}
      {!picked.length && <small>Check up to three players to compare. Stars save players to your career shortlist.</small>}
    </div>
    {overview && next && <p className="lineup-note">Next match · <TeamLink id={next.home}>{next.home}</TeamLink> v <TeamLink id={next.away}>{next.away}</TeamLink> · {l.teams[team]!.lineup ? 'Saved XI' : 'Projected XI'}</p>}
    <div className={'gm-data gm-scroll'+(market?.open?' gm-free-agents':'')} ref={scroller}>
      <table className="stats">
        <thead><tr>{cols.map(c => <th key={c.label} aria-sort={sortCol === c ? descending ? 'descending' : 'ascending' : 'none'}>
          <button title={c.title ?? c.label} onClick={() => {
            setSort({ key:c.label, desc:sortCol === c ? !descending : !['XI','Player','Team','Role','Age','Econ'].includes(c.label) }); setIndex(0);
          }}>{c.label}{sortCol === c ? descending ? ' ↓' : ' ↑' : ''}</button>
        </th>)}{showTrade && <th>Trade</th>}</tr></thead>
        <tbody>{rows.slice(page * pageSize,(page+1)*pageSize).map(row => {
          const {p} = row, checked = picked.includes(p.id), saved = shortlist.has(p.id);
          const terms=market?.open ? market.quote(p) : null;
          const canTrade = p.contract && tradeOpen(l,p.contract.teamId) && !moved(l,p.id) && isAvailable(p,nextFixture(l)?.date ?? null);
          return <tr key={p.id} className={checked ? 'mine' : overview && xi.includes(p.id) ? 'in-xi' : ''}>
            <td><div><input type="checkbox" aria-label={'Compare ' + p.name} checked={checked} disabled={!checked && picked.length === 3}
              onChange={() => setPicked(checked ? picked.filter(id => id !== p.id) : [...picked,p.id])}/>
              <button className="gm-star" disabled={game.view.busy} aria-pressed={saved} aria-label={'Shortlist ' + p.name} onClick={() => game.shortlist(p.id)}>{saved ? '★' : '☆'}</button>
              <PName p={p} onOpen={onPlayer}/>{p.injury && <span title={p.injury.what} className="gm-hurt">+{p.injury.left}</span>}
            </div></td>
            {cols.slice(1).map(c => <td key={c.label} className={c===change?(Number(c.value(row))>0?'gain':Number(c.value(row))<0?'loss':''):sortCol===c?'sorted':''}>{terms && c.label==='Cost' ?
              terms.issue ? <span>{show(c,row)}<br/><small>{terms.issue}</small></span> :
                <button className="linkish sign-agent" disabled={game.view.busy || game.view.save.state==='conflict'} onClick={()=>setOffer({p,salary:terms.salary})}>Sign · {show(c,row)}</button>
              : c.label==='Team' ? <Mentions>{show(c,row)}</Mentions> : show(c,row)}</td>)}
            {showTrade && <td>{canTrade && <button className="linkish start-deal" disabled={game.view.busy} onClick={() => tradeFor(p.id)}>
              {p.contract?.teamId === l.userTeam ? 'Offer' : 'Acquire'}
            </button>}</td>}
          </tr>;
        })}</tbody>
      </table>
    </div>
    {!rows.length && <p className="muted">{start === 'shortlist' && !shortlist.size ? 'Star players from a roster, player profile or ratings table to see them here.' :
      free && availableOnly ? 'No eligible players. Check your purse and squad limits.' : stats ? 'No appearances match these filters. Try another season or team.' : 'No players match these filters.'}</p>}
    <Pager count={rows.length} size={pageSize} page={page} change={setIndex}/>
    {comparing && <Dialog wide title="Player comparison" onClose={() => setComparing(false)}>
      <p className="muted">Current ratings and contracts · IPL career totals</p>
      <div className="gm-scroll"><table className="stats">
        <thead><tr><th>Player</th>{selected.map(({p}) => <th key={p.id}><PlayerLink id={p.id}>{p.name}</PlayerLink></th>)}</tr></thead>
        <tbody>{[...cols.slice(2,3), ...skills, ...contracts.slice(1), matches, ...batting.slice(1,5), ...bowling.slice(1,3), bowling[4]!].map((c,i) =>
          <tr key={i}><td>{c.title ?? c.label}</td>{selected.map(r => <td key={r.p.id}><Mentions>{show(c,r)}</Mentions></td>)}</tr>)}</tbody>
      </table></div>
    </Dialog>}
  </>;
}
