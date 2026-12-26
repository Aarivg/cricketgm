import {inviteToAuction} from '../../../shared/dynasty/league.ts';
import {commitFantasy} from '../../../shared/dynasty/fantasy.ts'
import {advanceCircuit} from '../../../shared/dynasty/affiliate.ts'
import {setLoanHelp,configure,dutyKeys,takeOver,type Duty} from '../../../shared/dynasty/office.ts'
import {passRight,pendingRight} from '../../../shared/dynasty/affiliate.ts'
import {jersey} from '../../../shared/dynasty/jerseys.ts';
import {tiers} from '../../../shared/dynasty/commissioner.ts';
import {commercialDeal} from '../../../shared/dynasty/business.ts';
import {packages} from '../../../shared/dynasty/trades.ts';
import {selectNation} from '../../../shared/dynasty/international.ts';
import {specialist,treatment} from '../../../shared/dynasty/affiliate.ts';
import {retainLocal} from '../../../shared/dynasty/affiliate.ts';
import {negotiate} from '../../../shared/dynasty/affiliate.ts';
import {observeYear} from '../../../shared/dynasty/spectator.ts';
import {invest as fundClub,chooseClub,loan,recall,promote} from '../../../shared/dynasty/affiliate.ts'
import {editPlayer,editRules,switchClub} from '../../../shared/dynasty/commissioner.ts';
import {cycle} from '../../../shared/dynasty/trades.ts';
import {extendDeal} from '../../../shared/dynasty/management.ts';
import { invest,hire } from '../../../shared/dynasty/management.ts';
import { enterOffseason } from '../../../shared/dynasty/jobs.ts';
import { signFreeAgent } from '../../../shared/dynasty/freeAgents.ts';
import { finishPlayoff, prepareBroadcast, type Broadcast } from '../../../shared/dynasty/playback.ts';
import { completeTrade, declineOffer } from '../../../shared/dynasty/trades.ts';
import { createAuction, pause, toPublic } from '../../../shared/engine.ts';
import { AuctionRunner } from '../../../shared/runner.ts';
import {
  RuleError, prepareOpening, finishAuction, lockDecisions, nextFixture, playMatch, setDecisions, setLineup, setSubs, setWatch, toggleShortlist, simulate, type SimMode,
  draftDone, draftNext, finishDraft,
} from '../../../shared/dynasty/league.ts';
import { IDEAL, explainWin, ownerValuation, squadOf } from '../../../shared/dynasty/owners.ts';
import { overall } from '../../../shared/dynasty/lineup.ts';
import { planExpansion, listForTrade, adoptIplFormat, chooseToss, nominate, retainOffer, offerContract, scout, setMatchLimit, upgradeAcademy } from '../../../shared/dynasty/management.ts';
import type { Career, League, TradeOffer } from '../../../shared/dynasty/types.ts';
import type { AuctionState, PaceId } from '../../../shared/types.ts';
import type { GameView, Notice } from '../game.ts';
import type { GameData } from '../ui.tsx';
import { randomId } from '../util.ts';
import { ConflictError, writeLeague, writeLive } from './db.ts';

export const basisText = { 'game-estimate': 'Game estimate', 'role-based': 'Role-based start', prospect: 'Fictional prospect' } as const;

export interface DynastyView {
  broadcast: Broadcast | null;
  league: League;
  live: AuctionState | null;
  auction: GameView | null;
  busy: boolean;
  /** Last message from a simulation stop or a refused action. */
  message: Notice | null;
  save: { state: 'saved' | 'saving' | 'failed' | 'conflict'; text: string };
}

/** One open dynasty: applies decisions, plays matches, runs auctions, and saves after each of them. */
export class DynastyGame {
  view: DynastyView;
  private listeners = new Set<() => void>();
  private runner: AuctionRunner | null = null;
  private lastRevision: number | null;
  private queue: Promise<void> = Promise.resolve();
  private liveQueued = false;
  private stopping = false;
  private closed = false;
  private reason: { lot: string; text: string | null } = { lot: '', text: null };

  constructor(league: League, live: AuctionState | null, isNew: boolean) {
    this.lastRevision = isNew ? null : league.revision;
    const prepared=live ? league : prepareOpening(league);
    const upgraded=prepared!==league;
    if (upgraded) league={...prepared,revision:league.revision+1};
    this.view = { league, live, broadcast: null, auction: null, busy: false, message: null, save: { state: 'saved', text: 'Saved' } };
    if (live) { this.startRunner(live); }
    if (isNew || upgraded) this.saveLeague();
  }
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getView = () => this.view;
  private set(patch: Partial<DynastyView>): void { if (this.closed) return; this.view = { ...this.view, ...patch }; this.listeners.forEach((f) => f()); }
  hush = () => { if (this.view.message) this.set({ message: null }); };
  say(text: string, tone: Notice['tone'] = 'good'): void { this.set({ message: { id: Date.now() + Math.random(), text, tone } }); }

  // ---- saving ----

  private enqueue(job: () => Promise<void>): Promise<void> {
    if (this.view.save.state !== 'conflict') this.set({ save: { state: 'saving', text: 'Saving' } });
    this.queue = this.queue.then(async () => {
      if (this.view.save.state === 'conflict') return;
      try { await job(); this.set({ save: { state: 'saved', text: 'Saved' } }); }
      catch (e) {
        if (e instanceof ConflictError) { this.runner?.stop(); this.set({ save: { state: 'conflict', text: `${e.message} Reload to carry on from there.` } }); }
        else this.set({ save: { state: 'failed', text: 'This browser did not save your last step. Export the dynasty to keep it.' } });
      }
    });
    return this.queue;
  }
  private saveLeague(): Promise<void> {
    const { league } = this.view, live = this.paused();
    return this.enqueue(async () => { await writeLeague(league, this.lastRevision, live); this.lastRevision = league.revision; });
  }
  /** Bids come fast, so only the newest auction state waits in the queue. */
  private saveLive(): void {
    if (this.liveQueued) return;
    this.liveQueued = true;
    void this.enqueue(async () => { this.liveQueued = false; const s = this.paused(); if (s && this.lastRevision !== null) await writeLive(this.view.league.id, s, this.lastRevision); });
  }
  private paused(): AuctionState | null { const s = this.view.live; return s && pause(s, Date.now()); }
  settled = () => this.queue;
  private conflicted = (): boolean => this.view.save.state === 'conflict';

  fantasy=(choices:string[])=>this.apply(l=>commitFantasy(l,choices))
  advanceCircuit=(days:number)=>this.apply(l=>advanceCircuit(l,days))
  management=(manual:string[])=>this.apply(l=>configure(l,manual))
  pass=(id:string)=>this.apply(l=>passRight(l,id))
  markRead=(ids:string[])=>this.apply(l=>({...l,revision:l.revision+1,office:{...l.office,manual:l.office?.manual??dutyKeys,year:l.season,read:[...new Set([...l.office?.read??[],...ids])].slice(-200)}}))
  private manual(key:Duty,fn:(l:League)=>League){return this.apply(l=>fn(takeOver(l,key)))}
  private apply(fn: (l: League) => League): boolean {
    if (this.view.save.state === 'conflict' || this.view.busy) return false;
    try { this.set({ league: fn(this.view.league), message: null }); } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      this.say(e.message, 'bad');
      return false;
    }
    void this.saveLeague();
    return true;
  }

  // ---- auction ----

  openAuction(pace: PaceId, breaks: boolean): void {
    const plan = this.view.league.auction;
    if (!plan || this.view.live) return;
    this.startRunner(createAuction({ seed: plan.seed, pace, breaks, now: Date.now() }, plan.setup));
    this.runner!.start();
  }
  private onAuto = false;
  private startRunner(state: AuctionState): void {
    // While the AI bids for you, your team plans like any other.
    const value = ownerValuation(this.view.league, () => (this.onAuto ? [] : [this.view.league.userTeam]));
    const me = this.view.league.userTeam;
    this.runner = new AuctionRunner(state, {
      now: () => Date.now(), humans: () => [me], limitOf: (s, t) => value(s, t).limit,
      // Players nobody wants go by quickly. Your starred targets always get the full clock.
      mayHurry: (s) => !this.view.league.watch.includes(s.lot!.playerId),
      onChange: (s) => {
        if (s.phase === 'complete') this.runner?.stop();
        this.set({ live: s, auction: this.auctionView(s) });
        this.saveLive();
      },
    });
    this.view = { ...this.view, live: state, auction: this.auctionView(state) };
  }
  private auctionView(s: AuctionState, notice: Notice | null = null): GameView {
    const l = this.view.league, me = l.userTeam, watch = new Set(l.watch);
    const all = Object.keys(l.teams), others = all.filter((t) => t !== me);
    if (s.lot && s.lot.status !== 'open' && this.reason.lot !== s.lot.id) this.reason = { lot: s.lot.id, text: s.lot.bids.at(-1)?.teamId === me ? null : explainWin(l, s) };
    const at = s.lot?.index ?? -1;
    return {
      mode: 'solo', auction: toPublic(s), me, owners: { [me]: 'You' }, away: [], isHost: true, hostName: 'You', clockOffset: 0,
      notice, bidPending: false, online: true, resultDigest: null,
      dynasty: {
        watch, reason: s.lot && s.lot.status !== 'open' ? this.reason.text : null,
        targetsLeft: s.order.slice(at + 1).filter((o) => watch.has(o.playerId)).length,
        toggleWatch: (id) => this.toggleWatch(id),
        skip: (to) => {
          const set = s.lot?.setId;
          this.onAuto = to === 'auto';
          this.runner?.skip(to === 'auto' ? all : others, (x) => (to === 'target' ? watch.has(x.lot!.playerId) : to === 'set' ? x.lot!.setId !== set : false));
        },
      },
      bid: (amount) => {
        const lot = this.runner?.state.lot;
        if (!lot) return;
        const max=this.view.league.bidLimits?.[lot.playerId];
        if(max && amount>max){
          this.set({auction:this.auctionView(this.runner!.state,{id:Date.now(),text:'Above your auction board limit of ₹'+max+' lakh.',tone:'bad'})});
          return;
        }
        const o = this.runner!.bid({ teamId: me, lotId: lot.id, amount, requestId: randomId() });
        if (!o.ok) this.set({ auction: this.auctionView(this.runner!.state, { id: Date.now(), text: o.message, tone: 'bad' }) });
      },
      pass: () => { const lot = this.runner?.state.lot; if (lot) this.runner!.pass(me, lot.id); },
      resume: () => this.runner?.resume(),
      togglePause: () => (this.runner?.state.pausedRemaining === null ? this.runner.pause() : this.runner?.unpause()),
      leave: () => undefined, playAgain: () => undefined,
    };
  }
  signAgent(id:string, salary:number) {
    if (!this.apply(l=>signFreeAgent(l,id,salary))) return false;
    this.say(this.view.league.players[id]!.name + ' signed for the rest of the season.');
    return true;
  }
  expansion = (year: number | null) => this.apply(l => planExpansion(l,year));
  renameLeague = (name: string) => this.apply(l => ({ ...l, name, revision: l.revision + 1 }));
  updateOffice = (changes: Pick<League,'gmNotes' | 'savedTrades' | 'protectedPlayers'>) =>
    this.apply(l => ({ ...l, ...changes, revision:l.revision+1 }));
  editPlayer=(id:string,fields:Record<string,number>)=>this.apply(l=>editPlayer(l,id,fields));
  editRules=(budget:number,growth:number,risk:number)=>this.apply(l=>editRules(l,budget,growth,risk));
  switchClub=(id:string)=>this.apply(l=>switchClub(l,id));
  forceSwap=(out:string,incoming:string)=>this.apply(l=>cycle(l,[out,incoming],0,true));
  threeWay=(ids:string[],bonus:number,share=0)=>this.apply(l=>cycle(l,ids,bonus,false,share));
  extendDeal=(id:string)=>this.apply(l=>extendDeal(l,id));
  bidLimit=(id:string,n:number)=>this.apply(l=>{
    const bidLimits={...l.bidLimits};
    const lot=l.auction?.setup.order.find(o=>o.playerId===id);
    if(!lot||!Number.isSafeInteger(n)||n<0)throw new RuleError('Invalid bid limit.');
    if(n)bidLimits[id]=Math.max(lot.basePrice,n);else delete bidLimits[id];
    return {...l,bidLimits,revision:l.revision+1,watch:n?[...new Set([...l.watch,id])]:l.watch};
  });
  shortlist = (id: string) => this.apply(l => toggleShortlist(l, id));
  toggleWatch(id: string): void {
    const w = this.view.league.watch;
    this.apply((l) => setWatch(l, w.includes(id) ? w.filter((x) => x !== id) : [...w, id]));
    if (this.view.live) this.set({ auction: this.auctionView(this.runner?.state ?? this.view.live) });
  }
  /** Squads are charged here and nowhere else. The finished auction is cleared in the same save. */
  closeAuction(): void {
    const s = this.view.live;
    if (!s || s.phase !== 'complete') return;
    const live = this.view.live;
    this.view = { ...this.view, live: null, auction: null };
    if (!this.apply((l) => finishAuction(l, s))) this.view = { ...this.view, live };
    else { this.runner = null; }
  }

  match = (answer: boolean | number) => this.runner?.match(answer);
  useIpl = () => this.apply(adoptIplFormat);
  nominate = (id:string) => !this.view.live && this.apply(l => nominate(l,id));
  matchLimit = (id: string, amount: number) => !this.view.live && this.apply(l => setMatchLimit(l, id, amount));
  toss = (choice: Career['toss']) => this.manual('captain',l => chooseToss(l, choice));
  academy = () => this.apply(upgradeAcademy);
  affiliate=(index:number,club:string,help?:boolean)=>this.apply(l=>{
    const next=chooseClub(l,index,club);
    return help===undefined?next:setLoanHelp(next,help)
  });
  loanHelp=(enabled:boolean)=>this.apply(l=>setLoanHelp(l,enabled))
  autoPass=(enabled:boolean)=>this.apply(l=>l.affiliate?.owner===l.userTeam?{...l,revision:l.revision+1,affiliate:{...l.affiliate,autoPass:enabled}}:l)
  quickLoan=(id:string)=>this.apply(l=>loan(l,id))
  loan=(id:string,duty="Auto",guaranteed=false,minimum=0)=>this.manual('affiliate',l=>loan(l,id,duty,guaranteed,minimum));
  recall=(id:string)=>this.apply(l=>recall(l,id));
  promote=(id:string,cost:number)=>this.apply(l=>promote(l,id,cost));
  fundClub=(key:string)=>this.apply(l=>fundClub(l,key));
  trainPlayer=(id:string,focus:string)=>this.manual('training',l=>{const p=l.players[id];if(!p||p.contract?.teamId!==l.userTeam)return l;return {...l,revision:l.revision+1,players:{...l.players,[id]:{...p,training:{fitness:0,fielding:0,...p.training,focus}}}}});
  tickets=(ticket:number)=>this.manual('stadium',l=>l.fixtures.some(f=>f.result)?l:{...l,revision:l.revision+1,ticket});
  invite=(id:string)=>this.apply(l=>inviteToAuction(l,id));
  annualChanges=(enabled:boolean)=>this.apply(l=>({...l,revision:l.revision+1,rules:{...l.rules,fixedRules:!enabled}}));
  policy=(spots:4|6|8,overseas:number,growth:number,cycle:number)=>this.apply(l=>l.phase!=='offseason'||l.rules.format?l:{...l,revision:l.revision+1,rules:{...l.rules,policy:{spots,overseas},lineup:{...l.rules.lineup,maxOverseas:overseas},purse:{...l.rules.purse,growthPerSeasonLakh:growth},auctionCycle:{...l.rules.auctionCycle,megaEverySeasons:cycle}}});
  spell=(id:string,spell:string)=>this.apply(l=>l.players[id]?.contract?.teamId===l.userTeam?{...l,revision:l.revision+1,players:{...l.players,[id]:{...l.players[id]!,spell}}}:l);
  weather=(rain:boolean)=>this.apply(l=>l.phase==='offseason'?{...l,revision:l.revision+1,rules:{...l.rules,rain}}:l);
  async observe(years:number){
if(this.view.busy||this.view.live||this.view.broadcast||this.conflicted())return;
this.stopping=false;this.set({busy:true,message:null});
try{for(let i=0;i<years;i++){
await new Promise(resolve=>setTimeout(resolve,40))
const l=this.view.league;
if(this.closed||this.stopping||this.conflicted()||l.phase==='recap'&&l.season>=l.rules.finalSeason)break;
this.set({league:observeYear(l)});await this.saveLeague()
}}catch(e){this.say((e as Error).message,'bad')}finally{this.set({busy:false})}
}
  offerRights=(id:string,bid:number,years=1)=>this.apply(l=>negotiate(l,id,bid,years));
  localDeal=(id:string,y:number,bid?:number)=>this.apply(l=>retainLocal(l,id,y,bid));
  specialist=(role:string,name:string)=>this.manual('academy',l=>specialist(l,role,name));
 rehab=(id:string)=>this.apply(l=>treatment(l,id));
  selectNation=(c:string,ids:string[],captain:string)=>this.manual('national',l=>selectNation(l,c,ids,captain));
  packages=(r:Record<string,string>,b:number,c:'playoffs'|'title'|'appearances',s:number)=>this.apply(l=>packages(l,r,b,c,s));
  commercial=(fee:number,bonus:number)=>this.apply(l=>commercialDeal(l,fee,bonus));
  divide=(ids:string[],legs:number)=>this.apply(l=>tiers(l,ids,legs));
  overPlan=(n:number,pair:[string,string])=>this.manual('bowling',l=>({...l,revision:l.revision+1,overs:{...l.overs,[n]:pair}}));
  captainPlan=(id:string,style:string)=>this.manual('captain',l=>({...l,revision:l.revision+1,skipper:{id,style}}));
  jersey=(id:string,n:number,retire:boolean)=>this.apply(l=>jersey(l,id,n,retire));
  hire=(role:string,name:string,years=1,pay?:number)=>this.manual('staff',l=>hire(l,role,name,years,pay));
  invest=(id:string)=>this.apply(l=>invest(l,id));
  scout = (id: string) => this.apply(l => scout(l, id));
  retainOffer = (id:string, salary:number) => this.apply(l => retainOffer(l,id,salary));
  decline = (id: string) => {
    if (this.apply(l => declineOffer(l,id))) this.say('Trade offer declined.');
  };
  trade = (offer: TradeOffer, inquiryId?: string) => {
    if (!this.apply(l => completeTrade(l,offer,inquiryId))) return false;
    this.say('Deal completed with ' + offer.partner + '. Both squads have been updated.');
    return true;
  };
  listTrade = (id:string) => this.apply(l => listForTrade(l,id));
  offer = (id: string, salary: number, outgoing:string[], cash:number, bridge?:string,guarantee=0,release=false) => {
    if (this.apply(l => offerContract(l, id, salary, outgoing, cash, bridge,guarantee,release))) {
      const p = this.view.league.players[id]!;
      this.say(p.contract?.teamId === this.view.league.userTeam ? `${p.name} signed through ${p.contract.until}.` : 'The agent has countered your offer.');
    }
  };

  // ---- season ----

  watchLive = () => this.broadcast('club');
  watchNext = () => this.broadcast('next');
  private broadcast(focus: 'club' | 'next') {
    if (this.view.busy || this.view.broadcast || this.conflicted()) return;
    const bid=pendingRight(this.view.league)
    if(bid&&bid.round>=bid.deadline!-1){this.say('Match or decline the offer in Inbox before watching.','bad');return}
    try { this.set({ broadcast: prepareBroadcast(this.view.league,focus), message: null }); }
    catch (e) { if (!(e instanceof RuleError)) throw e; this.say(e.message,'bad'); }
  };
  finishBroadcast = (match: Broadcast) => {
    if (this.view.broadcast !== match || this.view.league === match.after) return;
    this.apply(current => finishPlayoff(current,match));
  };
  leaveBroadcast = () => this.set({ broadcast: null });

  async sim(mode: SimMode): Promise<void> {
    if (this.view.busy || this.view.save.state === 'conflict') return;
    this.stopping = false;
    this.set({ busy: true, message: null });
    const previous=this.view.league.records;
    let note = 'Stopped.', tone: Notice['tone'] = 'good';
    try {
      const run = simulate(this.view.league, mode);
      let count=0;
      for (;;) {
        const step = run.next();
        if (step.done) { note = step.value; break; }
        this.set({ league: step.value });
        if(++count%4!==0&&step.value.phase==='season'&&!this.stopping&&!this.closed)continue
        await this.saveLeague();
        if(this.view.save.state==='failed')break
        if (this.conflicted()) break;
        if (this.stopping || this.closed) break;
      }
    } catch (e) { if (!(e instanceof RuleError)) throw e; note = e.message; tone = 'bad'; } finally {
      if(!this.conflicted()&&this.lastRevision!==this.view.league.revision&&this.view.save.state!=='failed')await this.saveLeague()
      this.set({ busy: false });
    }
    const records=this.view.league.records;
    const broken=(Object.keys(records) as (keyof League['records'])[]).filter(k=>previous[k]&&previous[k]!==records[k]);
    if(broken.length)note+=' · New league records: '+broken.map(k=>records[k]!.text).join(', ');
    if (!this.conflicted()) this.say(note, tone);
  }
  stopSim = () => { this.stopping = true; };
  playOne = () => this.apply(playMatch);
  lineup = (ids: string[] | null) => this.manual('lineup',(l) => setLineup(l, ids));
  subs = (ids: string[] | null) => this.manual('lineup',(l) => setSubs(l, ids));

  // ---- offseason ----

  startOffseason = () => this.apply(l=>enterOffseason(l));
  takeJob = (team:string,strategy="",years=1) => this.apply(l=>enterOffseason(l,team,strategy,years));
  decide = (d: League['decisions']) => this.apply((l) => setDecisions(l, d));
  lock = () => this.apply(lockDecisions);
  draftPick = () => this.apply(draftNext);
  draftRest = () => this.apply((l) => { let n = l; while (!draftDone(n)) n = draftNext(n); return n; });
  closeDraft = () => this.apply(finishDraft);

  next = () => nextFixture(this.view.league);
  close(): void { if (this.runner && this.view.live?.phase !== 'complete') this.runner.pause(); this.runner?.stop(); this.closed = true; this.listeners.clear(); }

  /** Names, squads and labels for the shared auction screens. */
  gameData(): GameData {
    const l = this.view.league;
    const opening = !l.rules.format && l.season === 2027;
    return {
      lineup: l.rules.lineup, label: opening ? 'Real 2027 pool' : `${l.season}, simulated`, note: opening ? ', simulated bidding' : '',
      player: (id) => {
        const p = l.players[id]!;
        return {
          id, name: p.name, role: p.role, overseas: p.overseas, country: p.country ?? 'Overseas', rating: overall(p),
          tags: p.origin === 'prospect' ? ['Fictional prospect'] : [], facts: [['Age', String(p.age)], [p.country ?? 'Overseas', basisText[p.ratingBasis]]],
        };
      },
      setName: (id) => l.auction?.setNames[id] ?? id,
      skills: (id) => ({ bat: l.players[id]!.bat, bowl: l.players[id]!.bowl }),
      roster: (t) => [
        ...squadOf(l, t.id).map((p) => ({ playerId: p.id, price: p.contract!.salary, retained: true })),
        ...t.bought.map((b) => ({ ...b, retained: false })),
      ],
      ownerNote: (id) => `${l.rules.styles[l.teams[id]!.style].label.toLowerCase()}. ${l.rules.styles[l.teams[id]!.style].blurb}`,
      targets: IDEAL,
    };
  }
}
