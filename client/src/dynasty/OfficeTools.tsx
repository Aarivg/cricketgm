import { AuctionArchive } from './AuctionReview.tsx';
import { expansionOptions } from '../../../shared/dynasty/management.ts';
import { useState } from 'react';
import { nextUserFixture } from '../../../shared/dynasty/league.ts';
import { clubLines } from '../../../shared/dynasty/clubStats.ts';
import { isMegaSeason } from '../../../shared/dynasty/rules.ts';
import { makeExport } from '../../../shared/dynasty/save.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { copyText, download, store } from '../util.ts';
import type { DynastyView, DynastyGame } from './game.ts';
import type { HubTab } from './Shell.tsx';
import { teamName } from './parts.tsx';

type Props = {
  page:'notes'|'backup'|'exportStats'|'auto'|'events'|'expansion'|'preferences'|'manual'|'shortcuts'|'saves'|'cleanup'|'auction';
  onPlayer:(id:string)=>void;
  view:DynastyView; game:DynastyGame; go:(t:HubTab)=>void;
};

function Notes({game,view}:Props) {
  const l=view.league, notes=l.gmNotes??[];
  const [text,setText]=useState('');
  const [edit,setEdit]=useState<number|null>(null);
  const clear=()=>{setText('');setEdit(null);};
  const disabled=view.busy || view.save.state==='conflict';
  return <>
    <form className="gm-notes" onSubmit={e=>{
      e.preventDefault();
      const note={season:l.season,text:text.trim()};
      if(!note.text || disabled || (edit===null && notes.length>=200)) return;
      const gmNotes=edit===null?[note,...notes]:notes.map((n,i)=>i===edit?{...n,text:note.text}:n);
      if(game.updateOffice({gmNotes})) clear();
    }}>
      <label htmlFor="note">{edit===null?'New note':'Edit note'} · {notes.length}/200</label>
      <textarea id="note" rows={4} maxLength={2000} value={text} onChange={e=>setText(e.target.value)} placeholder="Scouting notes, auction plans or a reminder for your next match…"/>
      <button className="btn btn-main" disabled={disabled || !text.trim() || (edit===null && notes.length>=200)}>Save note</button>
      {edit!==null && <button type="button" className="btn btn-quiet" onClick={clear}>Cancel</button>}
    </form>
    {notes.map((n,i)=><article className="office-line" key={i}>
      <div><strong>{n.season}</strong><p className="gm-note-text">{n.text}</p></div>
      <button className="btn btn-line" disabled={edit!==null || !!text} onClick={()=>{setEdit(i);setText(n.text);document.getElementById('note')?.focus();}}>Edit</button>
      <button className="btn btn-quiet" disabled={disabled || edit!==null} onClick={()=>{
        if(window.confirm('Delete this note?')) game.updateOffice({gmNotes:notes.filter((_,j)=>i!==j)});
      }}>Delete</button>
    </article>)}
  </>;
}

function statsCsv(l:League,year:number) {
  const escape=(v:string|number)=>{
    const s=String(v);
    return '"'+(/^[\s]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
  };
  const rows=Object.values(l.players).flatMap(p=>p.seasons.filter(s=>!year || s.season===year)
    .flatMap(clubLines).filter(s=>s.m).map(s=>[s.season,s.teamId,p.name,p.role,s.m,s.inn,s.runs,s.balls,s.outs,s.hs,s.fours,s.sixes,s.bowlBalls,s.conceded,s.wkts,s.catches??0]));
  if(!rows.length) return '';
  return ['Season,Team,Player,Role,Matches,Innings,Runs,Balls,Outs,High score,Fours,Sixes,Balls bowled,Conceded,Wickets,Catches',
    ...rows.map(row=>row.map(escape).join(','))].join('\r\n');
}

function Export({view,page}:Props) {
  const l=view.league, stats=page==='exportStats';
  const [year,setYear]=useState(l.season);
  const [message,setMessage]=useState('');
  const csv=stats?statsCsv(l,year):'';
  const data=()=>stats?csv:makeExport(l,view.live,new Date().toISOString());
  const name='Cricket GM '+l.userTeam+' '+(stats?(year||'career')+'.csv':l.season+'.json');
  return <section>
    <h2>{l.name} · {l.season}</h2>
    <p>{stats?'Batting, bowling and fielding totals by franchise. Players who switched teams have a row for each club.':
      'Save a copy of your league, including match history, notes and trade drafts. Choose Switch league and then Import league to restore it in a new slot.'}</p>
    {stats && <div className="gm-filters"><select aria-label="Export season" value={year} onChange={e=>{setYear(Number(e.target.value));setMessage('');}}>
      <option value={0}>All seasons</option>
      {[...new Set([l.season,...l.history.map(h=>h.season)])].map(y=><option key={y}>{y}</option>)}
    </select></div>}
    {stats && !csv?<p>No player appearances to export for this period.</p>:<div className="gm-filters">
      <button className="btn btn-main" onClick={()=>setMessage(download(name,data(),stats?'text/csv;charset=utf-8':'application/json')?
        'Download requested. If your browser blocks it, use Copy.':'Download blocked. Try Copy.')}>Download {stats?'CSV':'JSON'}</button>
      <button className="btn btn-line" onClick={async()=>setMessage(await copyText(data())?'Copied to clipboard.':'Clipboard access blocked.')}>Copy</button>
    </div>}
    <p role="status">{message}</p>
  </section>;
}

function ExpansionControls({game,view}: Pick<Props,'game'|'view'>) {
  const l=view.league, count=Object.keys(l.teams).length;
  const {pair,years,pending}=expansionOptions(l);
  const [year,setYear]=useState(years[0]);
  const selected=year && years.includes(year) ? year : years[0];
  const last=pending.at(-1);
  const blocked=view.busy || !!view.live || view.save.state==='conflict';
  return <section className="draft-controls">
    <h2>{count} teams · {count>=12?6:4} playoff spots</h2>
    <p>With 12 teams, each club plays 16 matches and six qualify for the playoffs. The top two earn byes. With 14 teams, each club plays 18 matches and six qualify.</p>
    {pair && selected && <>
      <h3>Add {pair.teams.map(t=>teamName(t)).join(' and ')}</h3>
      <div className="gm-filters">
        <select aria-label="Expansion year" value={selected} onChange={e=>setYear(Number(e.target.value))}>
          {years.map(y=><option key={y} value={y}>{y} mega auction</option>)}
        </select>
        <button className="btn btn-main" disabled={blocked} onClick={()=>game.expansion(selected)}>Add expansion draft</button>
      </div>
    </>}
    {last && <button className="btn btn-line" disabled={blocked} onClick={()=>{
      if(window.confirm('Cancel the future draft for '+last.teams.map(t=>teamName(t)).join(' and ')+'? Existing teams and fixtures stay in place.')) game.expansion(null);
    }}>Cancel last scheduled draft</button>}
    {view.live && <p>Finish the auction to change upcoming drafts.</p>}
    {!!pending.length && <p className="muted">Drafts run in order before mega auctions. To change a year, cancel the last scheduled draft and add it again.</p>}
  </section>;
}

function Calendar({view,page,go,game,onPlayer}:Props) {
  const l=view.league, r=l.rules;
  const remaining=r.expansion.waves.filter(w=>w.teams.some(t=>!l.teams[t]));
  const years=Array.from({length:r.finalSeason-l.season+1},(_,i)=>l.season+i);
  const rows=years.map(year=>{
    const mega=isMegaSeason(r,year);
    const pending=year>l.season || l.phase==='offseason';
    const teams=year===l.season && l.draft ? l.draft.teams :
      mega && pending && remaining[0] && remaining[0].season<=year ? remaining.shift()!.teams : [];
    return {year,teams,auction:mega?'Mega auction':year===2027?'Opening auction':'Mini auction'};
  });
  if(page==='auction') return <>
    <section><h2>{l.season} · {rows[0]?.auction}</h2>
      <p>{l.phase==='offseason'?'Complete your contract and retention decisions to open the next auction.':
        l.phase==='draft'?'The expansion draft takes place before the auction.':
        l.phase==='auction'?view.live?'Review your purchases and start the season.':'Set bidding alerts and choose your pace in the auction room.':
        rows[1]?'Next window · '+rows[1].year+' '+rows[1].auction.toLowerCase():'This is the last season with a real player intake.'}</p>
      <div className="gm-filters">
        {['auction','offseason','draft'].includes(l.phase) && <button className="btn btn-main" onClick={()=>go('home')}>Continue {l.phase}</button>}
        <button className="btn btn-line" onClick={()=>go('shortlist')}>Watch list ({l.shortlist?.length??0})</button>
        <button className="btn btn-line" onClick={()=>go('unsigned')}>Free agents</button>
        <button className="btn btn-line" onClick={()=>go('transactions')}>Transactions</button>
      </div>
    </section>
    <p>Other drafts · <button className="linkish" onClick={()=>go(l.phase==='draft'?'home':'expansion')}>Expansion Draft</button> · <button className="linkish" onClick={()=>go('fantasy')}>Fantasy Draft</button></p>
    <AuctionArchive l={l} onPlayer={onPlayer}/>
  </>;
  const events=page==='expansion'?rows.filter(r=>r.teams.length):rows;
  return <>
    {page==='expansion' && <ExpansionControls game={game} view={view}/>}
    {page==='expansion' && <p>New franchises can draft up to {r.expansion.picks} players each before a mega auction. Each existing club can lose up to {r.expansion.maxFromOneTeam} players.</p>}
    {!events.length && <p>No future drafts scheduled.</p>}
    {events.map(row=><div key={row.year} className="office-line">
      <div><strong>{row.year} · {row.auction}</strong>
        {!!row.teams.length && <p>Expansion draft · {row.teams.map(t=>teamName(t)).join(' and ')}</p>}
      </div>
      {row.year===l.season && <button className="btn btn-line" onClick={()=>go('home')}>Current season</button>}
      {row.year===r.finalSeason && <span>Final season</span>}
    </div>)}
  </>;
}

function Preferences() {
  const [hide,setHide]=useState(()=>store.get('local','cricketgm.hideScores')==='1');
  return <section><h2>Match scores</h2>
    <label><input type="checkbox" checked={!hide} onChange={e=>{
      setHide(!e.target.checked);
      store.set('local','cricketgm.hideScores',e.target.checked?null:'1');
      window.dispatchEvent(new Event('cricketgm-display'));
    }}/> Show the score strip above each page</label>
    <p className="muted">This preference and collapsed sidebar sections are remembered on this browser.</p></section>;
}

export function OfficeTools(props:Props) {
  const {game,view,page,go}=props;
  const l=view.league;
  const link=(id:HubTab,name:string)=><button className="linkish" onClick={()=>go(id)}>{name}</button>;
  switch(page) {
    case 'notes':return <Notes {...props}/>;
    case 'backup':case 'exportStats':return <Export {...props}/>;
    case 'events':case 'expansion':case 'auction':return <Calendar {...props}/>;
    case 'preferences':return <Preferences/>;
    case 'auto':return <>
      <p>Choose where to stop. Check your lineup and trade deadlines before advancing.</p>
      <div className="gm-filters">
        {view.busy?<button className="btn btn-line" onClick={game.stopSim}>Stop simulation</button>:l.phase==='season'?<>
          {nextUserFixture(l) && <button className="btn btn-main" onClick={game.watchLive}>Watch live</button>}
          <button className="btn btn-line" onClick={()=>void game.sim('match')}>Sim next match</button>
          <button className="btn btn-line" onClick={()=>void game.sim('week')}>Sim week</button>
          <button className="btn btn-line" onClick={()=>void game.sim('playoffs')}>Sim to playoffs</button>
        </>:l.phase==='playoffs'?<>
          <button className="btn btn-main" onClick={game.watchLive}>Watch live</button>
          <button className="btn btn-line" onClick={()=>void game.sim('match')}>Play instantly</button>
        </>:<>Simulation pauses for {l.phase} decisions. {link('home','Continue league')}</>}
      </div>
    </>;
    case 'cleanup':return <>
      <p>These actions apply to {l.name} only. {link('backup','Export a backup')} before clearing anything.</p>
      {(['gmNotes','savedTrades'] as const).map(key=>{
        const name=key==='gmNotes'?'notes':'saved trades';
        return <div className="office-line" key={key}><span>{l[key]?.length??0} {name}</span>
          <button className="btn btn-line" disabled={view.busy || !l[key]?.length || view.save.state==='conflict'} onClick={()=>{
            if(window.confirm('Permanently clear all '+name+' from this league?')) game.updateOffice({[key]:[]});
          }}>Clear {name}</button>
        </div>;
      })}
      <p>Use Switch league to manage entire save slots.</p>
    </>;
    case 'shortcuts':return <>
      {['/ or Ctrl K or ⌘ K|Search players, teams and pages','↑ or ↓|Move through search results','Enter|Open selected result','Esc|Close search or menu','Tab or Shift Tab|Move between controls','Space or Enter|Activate a focused button'].map(line=>{
        const [keys,action]=line.split('|');
        return <div className="office-line" key={keys}><strong>{keys}</strong><span>{action}</span></div>;
      })}
    </>;
    case 'saves':return <>
      <p>Your league autosaves in this browser. Wait for Saved before closing the tab. Clearing site data removes local leagues.</p>
      <p>Use {link('backup','Export league')} to download a JSON backup. To restore it, choose Switch league, then Import league. The imported career gets a separate slot.</p>
      <p>{link('exportStats','Export stats')} creates a spreadsheet of performances. Only the JSON file can restore a career.</p>
    </>;
    case 'manual':return <>
      <section><h2>Drafts</h2><p>Use Players → {link('auction','Draft')} for the IPL auction. Schedule new franchises in {link('expansion','Expansion Draft')}. To redraft contracted players, open {link('fantasy','Fantasy Draft')} after the auction and before the opening match. Review the preview and {link('backup','export a backup')} before replacing rosters.</p></section>
      <section><h2>Build your squad</h2><p>Start in the {link('auction','auction hub')}. Add targets to your {link('shortlist','watch list')} and check {link('teams','rival budgets')} before bidding. Review your {link('contracts','contracts')} ahead of the offseason.</p></section>
      <section><h2>Review an auction</h2><p>Open the {link('auction','auction hub')} after starting the season. Choose a year to see grades, bargains and unsold players. The eligible club count reflects the last time each player came up for bidding.</p></section>
      <section><h2>Run a match</h2><p>Use {link('fixtures','Schedule')} to scout the opposition. During the season, pick your XI, batting order and substitutes under Team → Roster → Playing XI. Open Play to simulate a match or watch the next match ball by ball.</p></section>
      <section><h2>Improve the team</h2><p>{link('compare','Compare players')} and track {link('injuries','injuries')}. During the regular season, shop players on the {link('block','trading block')} or review {link('proposals','incoming offers')} before they expire.</p></section>
      <section><h2>Keep your progress</h2><p>{link('saves','Save and import')} explains backups. Use {link('shortcuts','keyboard shortcuts')} to get around the league.</p></section>
    </>;
  }
}
