import { useState } from 'react';
import { board } from '../../../shared/dynasty/jobs.ts';
import { formatCr } from '../../../shared/money.ts';
import type { DynastyGame } from './game.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { teamName } from './parts.tsx';

export function Jobs({l,game}:{l:League;game:DynastyGame}){
  const [choice,select]=useState('');
  const {trust,tenure,offers,fired}=board(l);
  const offer=offers.find(o=>o.team===choice);
  return <section className="club-card">
    <h2>{fired?'Contract terminated':'Job security'} · {l.userTeam}</h2>
    <div className="roster-overview"><span>Board trust <b>{trust}/100</b></span>
      <span>Seasons <b>{tenure}</b></span><span>{fired?'Choose your next club':trust<40?'Under review':trust<65?'Stable':'Secure'}</span></div>
    <p className="muted">Playoff finishes, profits, fans and improving U24 regulars influence trust. After three seasons, two consecutive misses with trust below 27 can cost you the job.</p>
    {!!offers.length && <><h3>Job offers for {l.season+1}</h3>
      {offers.map(o=><div className="office-line" key={o.team}>
        <div><b>{teamName(o.team)}</b> · #{o.rank} ({o.won}–{o.lost})<div className="muted">{formatCr(o.budget)} operating budget · Academy {o.academy} · {o.fans}% fans · {o.mandate}</div></div>
        <button className="btn btn-line" onClick={()=>select(o.team)}>Review {o.team}</button>
      </div>)}
      {offer && <div className="scout-note">
        <p>Join {teamName(offer.team)} and begin the {l.season+1} offseason? Your current club keeps its squad, finances and academy. Your GM record follows you.</p>
        <div className="gm-filters"><button className="btn btn-main" disabled={game.view.busy} onClick={()=>game.takeJob(offer.team)}>Accept {offer.team} job</button>
        <button className="btn btn-line" onClick={()=>select('')}>Cancel</button></div>
      </div>}
    </>}
  </section>;
}
