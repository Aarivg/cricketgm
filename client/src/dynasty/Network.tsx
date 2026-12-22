import {partners} from '../../../shared/dynasty/affiliate.ts';
import {Grid} from './Grid.tsx';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';


import {AffiliateOffice} from './AffiliateOffice.tsx'
import {Tour} from './Tour.tsx'
import {WorldLeagues} from './WorldLeagues.tsx'
import {formatCr} from '../../../shared/money.ts'
import {tour,tours} from '../../../shared/dynasty/tours.ts'
import {affiliateProgress} from '../../../shared/dynasty/affiliate.ts'
export function Network(props:{l:League;game:DynastyGame;onPlayer:(id:string)=>void}){
const {l}=props;
const a=l.affiliate,row=a&&tour(a.index,l.seed,l.season,affiliateProgress(l),a).table.find(t=>t.club===a.club);
return <section className="gm-panel"><h2>Affiliate dashboard</h2>{!a?<WorldLeagues {...props}/>:<><p>{tours[a.index]} · {a.club} · {row?.wins} wins in {row?.played} matches · Development budget {formatCr(l.career.budget)}</p><AffiliateOffice {...props} index={a.index} year={l.season} jump={()=>{}}/><Tour event={tours[a.index]!} seed={l.seed} year={l.season} fraction={affiliateProgress(l)} affiliate={a}/></>}<h3>Rival partnerships</h3><Grid headers={['Owner','League','Partner']} rows={partners(l).map(n=>[n.id,n.event,n.club])}/></section>}
