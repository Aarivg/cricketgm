import { TeamLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import { projection } from '../../../shared/dynasty/potential.ts';
import { direction } from '../../../shared/dynasty/direction.ts';
import { happiness } from '../../../shared/dynasty/morale.ts';
import { useMemo } from 'react';
import { findPackages,type Priority } from '../../../shared/dynasty/finder.ts';
import { nextFixture } from '../../../shared/dynasty/league.ts';
import { isAvailable,overall } from '../../../shared/dynasty/lineup.ts';
import { squadOf } from '../../../shared/dynasty/owners.ts';
import { tradeStatus,moved,tradeOpen } from '../../../shared/dynasty/trades.ts';
import type { League,TradeOffer } from '../../../shared/dynasty/types.ts';
import { formatCr } from '../../../shared/money.ts';
import { ROLES } from '../../../shared/types.ts';
import { PName } from './parts.tsx';

export function Finder({l,tradeFor,onPlayer}:{l:League;tradeFor:(o:TradeOffer)=>void;onPlayer:(id:string)=>void}){
  const [give,set]=usePageState<string[]>('Finder.give', []);
  const [priority,choose]=usePageState<Priority>('Finder.priority', 'Fit');
  const [role,filter]=usePageState('Finder.role', '');
  const [shop, S] = usePageState('Finder.shop', false);
  const offers = useMemo(
    () =>
      shop
        ? Array.from(
            new Map(
              (['Fit', 'Youth', 'Cash', 'Save salary'] as const)
                .flatMap((k) => findPackages(l, give, k))
                .map((t) => [JSON.stringify(t.offer), t]),
            ).values(),
          )
        : findPackages(l, give, priority, role),
    [shop, l, give, priority, role],
  );
  if(!tradeOpen(l,l.userTeam))return <p>The trade finder opens between regular-season matches.</p>;
  const date=nextFixture(l)!.date;
  const players=squadOf(l,l.userTeam).sort((a,b)=>overall(b)-overall(a));
  return <>
    <div className="gm-filters">
      <label onChange={()=>S(false)}>Priority <select value={priority} onChange={e=>{choose(e.target.value as Priority);filter('');}}>
        {['Fit','Youth','Save salary','Cash'].map(x=><option key={x}>{x}</option>)}</select></label>
      {priority!=='Cash' && <label onChange={()=>S(false)}>Incoming role <select value={role} onChange={e=>filter(e.target.value)}>
        <option value="">Any</option>{ROLES.map(x=><option key={x}>{x}</option>)}</select></label>}
      <button className="btn btn-line" onClick={()=>set([])}>Clear selection</button>
    </div>
    <div className="pre"><section><h2>Send up to two players</h2>
      <ul className="rows">{players.map(p=>{
        const locked=moved(l,p.id)||!isAvailable(p,date);
        return <li key={p.id}><input type="checkbox" aria-label={'Offer '+p.name} checked={give.includes(p.id)}
          disabled={locked||give.length>=2&&!give.includes(p.id)} onChange={e=>set(e.target.checked?[...give,p.id]:give.filter(id=>id!==p.id))}/>
          <span className="r-name"><PName p={p} onOpen={onPlayer}/><small>{p.role} · {p.age} yrs · {overall(p)} OVR {locked?'· Unavailable':happiness(l,p)?.request?'· Wants a trade':''}</small></span>{formatCr(p.contract!.salary)}<button className="btn btn-line" disabled={locked} onClick={()=>{set([p.id]);S(true)}}>Shop</button></li>;
      })}</ul></section>
      <section><h2>Available deals · {offers.length}</h2>
        <p className="muted">{!give.length?'Select players to ask every franchise for terms.':!offers.length?'No legal offers. Try changing the role, priority or players.':shop?'Comparing every priority, including cash.':'One quote per interested team. Review the full terms before confirming.'}</p>
        {offers.map(({offer:o,saving,reason})=><div className="office-line" key={JSON.stringify(o)}><div>
          <strong><TeamLink id={o.partner}>{o.partner}</TeamLink> · {direction(l,o.partner).mode}</strong> · {reason}
          {o.get.map(id=>{const p=l.players[id]!;return <div key={id}><PName p={p} onOpen={onPlayer}/> · {tradeStatus(p)} · {p.role} · {p.age} yrs · {overall(p)} OVR / {projection(l,p).pot} POT
            <small> · {formatCr(p.contract!.salary)} through {p.contract!.until}</small></div>;})}
          <small>{o.cash===0?'Even swap':(o.cash>0?'Pay ':'Receive ')+formatCr(Math.abs(o.cash))} · Purse {saving>=0?'+':'−'}{formatCr(Math.abs(saving))}</small>
        </div><button className="btn btn-line" onClick={()=>tradeFor(o)}>Review {o.partner}</button></div>)}
      </section></div>
  </>;
}
