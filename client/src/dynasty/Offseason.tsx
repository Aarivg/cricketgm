import { RenameLeague } from './RenameLeague.tsx';
import { LeagueLink, Mentions, PlayerLink, TeamLink } from './LeagueLinks.tsx';
import { changeDetails, proposal, resultLabel } from '../../../shared/dynasty/evolution.ts';
import { featuredTours } from '../../../shared/dynasty/affiliate.ts';
import { Jobs } from './Jobs.tsx';
import { board } from '../../../shared/dynasty/jobs.ts';
import { clubLines, clubSeason } from '../../../shared/dynasty/clubStats.ts';
import { International } from './International.tsx';
import { Circuit } from './Circuit.tsx';
import { capped } from '../../../shared/dynasty/market.ts';
import { Awards, RetainTalks, TransferWindow } from './Career.tsx';
import { useState } from 'react';
import { formatCr } from '../../../shared/money.ts';
import { overall } from '../../../shared/dynasty/lineup.ts';
import { joiningIn, purseEffect, suggestDecisions } from '../../../shared/dynasty/league.ts';
import { squadOf } from '../../../shared/dynasty/owners.ts';
import { leagueStrengths, strengthsDuring } from '../../../shared/dynasty/strength.ts';
import { strengthRanks } from '../../../shared/strength.ts';
import { ordinal } from '../Strength.tsx';
import { expandedRetentions, retentionLimit, isMegaSeason } from '../../../shared/dynasty/rules.ts';
import type { DPlayer, Fixture } from '../../../shared/dynasty/types.ts';
import { ROLE_LABEL } from '../../../shared/types.ts';
import { Dialog, Paddle, teamStyle } from '../ui.tsx';
import type { DynastyGame, DynastyView } from './game.ts';
import { joinNames } from './Draft.tsx';
import { MatchLine, PName, Src, teamName } from './parts.tsx';

export function Recap({ game, view, onPlayer, onMatch, onTeam, onHistory }: { game: DynastyGame; view: DynastyView; onPlayer: (id: string) => void; onMatch: (f: Fixture) => void; onTeam: (id: string) => void; onHistory: () => void }) {
  const l = view.league, h = l.history[l.history.length - 1]!;
  const mega = isMegaSeason(l.rules, l.season + 1);
  const best = Object.values(l.players).map(p => ({ p, s: clubSeason(p,l.season,l.userTeam) })).filter((x) => x.s).sort((a, b) => (b.s!.runs + b.s!.wkts * 22) - (a.s!.runs + a.s!.wkts * 22)).slice(0, 3);
  const joining = joiningIn(l.rules, l.teams, l.season + 1);
  const finale = l.season === l.rules.finalSeason;
  const motion = proposal(l.rules,l.seed,l.season+1);
  const ballot = l.rules.ballot;
  const choice = ballot?.year===l.season+1 && ballot.team===l.userTeam ? ballot.choice : null;
  const mine = l.history.filter((x) => x.champion === (x.user.team??l.userTeam)).length;
  const finals = l.history.filter((x) => x.runnerUp === (x.user.team??l.userTeam)).length;
  return (
    <div className="dyn-page">
      {finale && (
        <section className="finale">
          <h1>Your dynasty, {l.history[0]!.season} to {l.season}</h1>
          <div className="row"><strong>{l.name}</strong><RenameLeague name={l.name} onSave={game.renameLeague} /></div>
          <p className="lede">{mine ? `${mine} title${mine > 1 ? 's' : ''}` : 'No titles'}{finals ? ` and ${finals} lost final${finals > 1 ? 's' : ''}` : ''} in {l.history.length} seasons. The real player pool is exhausted. No generated players will join.</p>
          <ol className="years">{l.history.map((x) => <li key={x.season} className={x.champion === (x.user.team??l.userTeam) ? 'won' : ''}><strong>{x.season}</strong><TeamLink id={x.champion} className="club-badge"><Paddle id={x.champion} size="s" /></TeamLink><small>{x.champion === (x.user.team??l.userTeam) ? 'You won' : `You: ${x.user.rank} of ${x.table.length}`}</small></li>)}</ol>
        </section>
      )}
      <section className="champ"><TeamLink id={h.champion} className="club-badge"><Paddle id={h.champion} size="l" /></TeamLink><div><h1><Mentions>{h.champion === l.userTeam ? 'You are champions' : `${teamName(h.champion)} are champions`}</Mentions></h1><p>They beat <TeamLink id={h.runnerUp}>{teamName(h.runnerUp)}</TeamLink> in the {h.season} final. <Src kind="sim" /></p><p>You {h.user.note === 'Champions' ? 'won it all' : h.user.note.charAt(0).toLowerCase() + h.user.note.slice(1)}{h.user.note.startsWith('Finished') ? ' in the league' : `, after finishing ${h.user.rank} of ${h.table.length} in the league`}.</p></div></section>
      <div className="pre">
        <section><h2>Playoffs</h2><ul className="fxs">{l.fixtures.filter((f) => f.stage !== 'league').map((f) => <MatchLine key={f.id} l={l} f={f} onOpen={onMatch} />)}</ul></section>
        <section><h2>Board review</h2>
          {h.board && <p>{h.playoffs.some(f => f.home === l.userTeam || f.away === l.userTeam) ? 'Made playoffs' : 'Missed playoffs'} · {formatCr(h.board.profit)} net result · {formatCr(h.board.bonus)} board bonus · {h.board.fans}/100 fan support</p>}
          <dl className="kv">

            {best.map(({ p, s }) => <div key={p.id}><dt>Your standout</dt><dd><PName p={p} onOpen={onPlayer} /> {s!.runs} runs, {s!.wkts} wickets</dd></div>)}
          </dl>
          {motion && <section className="gm-panel">
            <h3>{motion.season} league vote</h3>
            <p>{changeDetails(motion)}</p>
            <div className="gm-filters">
              {([true,false,null] as const).map(v=><button type="button" key={String(v)}
                className={'btn '+(v===choice?'btn-main':'btn-line')} aria-pressed={choice===v}
                onClick={()=>game.vote(v)}>{v===null?'Delegate':v?'Vote yes':'Vote no'}</button>)}
            </div>
            <small>Each franchise gets one vote. A majority passes the motion when the offseason starts. {choice===null?'Your club will vote automatically.':'Your vote is saved.'}</small>
          </section>}
          {!finale && !board(l).fired && <button className="btn btn-main btn-wide" onClick={() => game.startOffseason()}>Go to the {l.season + 1} offseason</button>}
          {!finale && <p className="muted">{mega ? `${l.season + 1} is a mega auction year. You can retain up to ${retentionLimit(l.rules,l.season + 1)} players.${joining ? ` ${joinNames(joining)} join the league.` : ''}` : `${l.season + 1} is a mini-auction year. Your squad stays unless you release players.`}</p>}
          <button className="btn btn-line" onClick={onHistory}>See history and records</button>
        </section>
      </div>
      {!finale && <Jobs l={l} game={game}/>}
      <Awards l={l} year={l.season} onPlayer={onPlayer} />
      <International l={l} onPlayer={onPlayer}/>
      <TeamOveralls l={l} onTeam={onTeam} />
      <RatingChanges l={l} onPlayer={onPlayer} />
    </div>
  );
}

/** Every franchise's overall as the season was played, and after the end-of-season rating changes. */
function TeamOveralls({ l, onTeam }: { l: DynastyView['league']; onTeam: (id: string) => void }) {
  const now = leagueStrengths(l), during = strengthsDuring(l, l.season), table = l.history.at(-1)!.table;
  const before = strengthRanks(during);
  const order = Object.keys(now.strengths).sort((a, b) => now.ranks[a]! - now.ranks[b]!);
  const finish = (id: string) => table.find((r) => r.teamId === id)?.rank;
  const me = l.userTeam, n = order.length;
  return (
    <section>
      <h2>Team overalls <Src kind="sim" /></h2>
      <p>You played the season as the {ordinal(before[me]!)} strongest of {n} ({during[me]!.overall.toFixed(1)}) and finished {ordinal(finish(me)!)} in the league. After the rating changes you are {ordinal(now.ranks[me]!)} ({now.strengths[me]!.overall.toFixed(1)}).</p>
      <div className="scroll"><table className="stats card strength-table">
        <thead><tr><th>#</th><th>Team</th><th>Overall</th><th>Bat</th><th>Bowl</th><th>Depth</th><th>In {l.season}</th><th>Change</th><th>Finished</th></tr></thead>
        <tbody>{order.map((id) => {
          const s = now.strengths[id]!, d = s.overall - during[id]!.overall;
          return (
            <tr key={id} className={id === me ? 'mine' : ''}>
              <td>{now.ranks[id]}</td>
              <td><TeamLink id={id} className="linkish team-code" style={teamStyle(id)} onClick={() => onTeam(id)}>{id}</TeamLink></td>
              <td><strong>{s.overall.toFixed(1)}</strong></td><td>{s.batting.toFixed(1)}</td><td>{s.bowling.toFixed(1)}</td><td>{s.depth.toFixed(1)}</td>
              <td>{during[id]!.overall.toFixed(1)} <small className="muted">{ordinal(before[id]!)}</small></td>
              <td><span className={d > 0.05 ? 'delta up' : d < -0.05 ? 'delta down' : 'delta'}>{d > 0 ? '+' : d < 0 ? '−' : ''}{Math.abs(d).toFixed(1)}</span></td>
              <td>{finish(id) ? ordinal(finish(id)!) : '-'}</td>
            </tr>
          );
        })}</tbody>
      </table></div>
      <p className="muted">Overall is the average rating of the best lawful XI. "In {l.season}" uses the ratings the season was played at.</p>
    </section>
  );
}

/** How the season moved ratings: your squad in full, and the league's biggest risers and fallers. */
function RatingChanges({ l, onPlayer }: { l: DynastyView['league']; onPlayer: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const moves = Object.values(l.players).flatMap((p) => { const c = p.progress.find((x) => x.season === l.season); return c && p.retired === null ? [{ p, c, d: c.to - c.from }] : []; });
  if (!moves.length) return null;
  const mine = moves.filter((x) => x.p.contract?.teamId === l.userTeam).sort((a, b) => b.d - a.d || b.c.to - a.c.to);
  const played = moves.filter((x) => (x.p.seasons.find((s) => s.season === l.season)?.m ?? 0) > 0);
  const up = [...played].sort((a, b) => b.d - a.d || b.c.to - a.c.to).slice(0, 5), down = [...played].sort((a, b) => a.d - b.d || b.c.to - a.c.to).slice(0, 5);
  const Row = ({ x }: { x: (typeof moves)[number] }) => (
    <li><span className={`r-rating move ${x.d > 0 ? 'up' : x.d < 0 ? 'down' : ''}`}>{x.d > 0 ? `+${x.d}` : x.d || '0'}</span><span className="r-name"><PName p={x.p} onOpen={onPlayer} /> <span className="muted">{x.c.from} to {x.c.to}</span><small>{x.c.why}</small></span></li>
  );
  return (
    <section>
      <h2>Rating changes <Src kind="sim" /></h2>
      <p className="muted">Batting and bowling develop separately. More balls give a clearer read on performance. Open a player's Development tab to see how age, training and results shaped each rating.</p>
      <div className="pre">
        <section><h3>Your squad</h3><ul className="rows">{(all ? mine : mine.slice(0, 8)).map((x) => <Row key={x.p.id} x={x} />)}</ul>
          {mine.length > 8 && <button className="btn btn-line" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${mine.length}`}</button>}</section>
        <section><h3>Biggest risers</h3><ul className="rows">{up.map((x) => <Row key={x.p.id} x={x} />)}</ul>
          <h3>Biggest fallers</h3><ul className="rows">{down.map((x) => <Row key={x.p.id} x={x} />)}</ul></section>
      </div>
    </section>
  );
}

export function Offseason({ game, view, onPlayer }: { game: DynastyGame; view: DynastyView; onPlayer: (id: string) => void }) {
  const l = view.league, r = l.rules, d = l.decisions;
  const amendment = r.amendments?.find(c=>c.season===l.season);
  const arrivals = Object.values(l.players).filter(p=>p.joined===l.season && !p.contract && !p.retired && p.origin==='newcomer')
    .sort((a,b)=>overall(b)-overall(a));
  const e = purseEffect(l, l.userTeam, d);
  const [confirm, setConfirm] = useState(false);
  const squad = squadOf(l, l.userTeam).sort((a, b) => overall(b) - overall(a) || (a.id < b.id ? -1 : 1));
  const chosen = new Set(e.mega ? d.retain : d.release);
  const cost = new Map(e.kept.map((x) => [x.playerId, x.cost]));
  const toggle = (id: string) => {
    const next = chosen.has(id) ? [...chosen].filter((x) => x !== id) : [...chosen, id];
    game.decide(e.mega ? { retain: next, release: [] } : { retain: [], release: next });
  };
  const news = l.transactions.filter((t) => t.season === l.season && t.teamId === l.userTeam && (t.type === 'retired' || t.type === 'expired'));
  const change = (p: DPlayer) => { const was = p.ratings[p.ratings.length - 1]?.[1]; const now = overall(p); return was === undefined || was === now ? '' : now > was ? `up ${now - was}` : `down ${was - now}`; };
  const joining = joiningIn(r, l.teams, l.season);
  const limit = retentionLimit(r,l.season);
  const full = e.mega && chosen.size >= limit;
  return (
    <div className="dyn-page with-dock">
      <h1>{l.season} {e.mega ? 'retentions' : 'releases'}</h1>
      <p className="lede">{e.mega ? `Keep up to ${limit}. Everyone else goes into the mega auction, where you can bid for them again.` : 'Your squad carries over. Release anyone you don’t want, and their salary comes back to your purse.'} Everyone is a year older. <Src kind="sim">House rules</Src></p>
      {amendment && <div className="banner"><span><strong>{resultLabel(amendment)}</strong> · {changeDetails(amendment)}</span></div>}
      {r.ipl && !r.format && <p><LeagueLink to={{kind:'tab',tab:'pathways'}}>World scouting</LeagueLink> · Invite real players before you lock your squad.</p>}
      {r.poolStart && !r.format && !!arrivals.length && <details className="adv">
        <summary>{arrivals.length} new registrations · {featuredTours(l.seed,l.season).join(' and ')} have extra places</summary>
        <p>Up to four players from each featured competition can register this year, alongside the domestic and international intake.</p>
        {arrivals.map(p=><div key={p.id}><PlayerLink id={p.id}>{p.name}</PlayerLink> · {p.role} · {p.age} yrs · {overall(p)} OVR · {p.id.startsWith('tour-') ? p.domestic?.[0]?.event : p.country}</div>)}
      </details>}
      {!r.ipl && <details className="adv"><summary>Change to the IPL auction format</summary>
        <p>Switch this career to role sets, simulated overseas availability, rival swaps and six combined retention and RTM slots through 2028, then eight total slots in any capped or uncapped mix. This replaces custom retention prices permanently. The current expansion schedule and RTM toggle stay in place.</p>
        <button className="btn btn-line" onClick={game.useIpl}>Use IPL format from {l.season}</button>
      </details>}
      {e.mega ? <p className="scout-note">Default retention slabs · {expandedRetentions(r,l.season) ? 'Eight total across retentions and RTMs, in any mix of capped and uncapped players. Capped players cost ₹18/14/11/18/14/11/18/14 Cr in rating order. Uncapped players cost ₹4 Cr each.' : r.ipl ? 'Up to five capped at ₹18/14/11/18/14 Cr in rating order and two uncapped at ₹4 Cr each. Six total including RTMs.' : r.retention.costsLakh.slice(0, limit).map(formatCr).join(' / ') + ' in rating order.'}

        {r.retention.rightToMatch && ` You have ${limit - chosen.size} Right to Match cards left.`}</p>
        : <TransferWindow l={l} game={game} onPlayer={onPlayer} />}
      <details className="adv"><summary>Domestic scouting</summary><Circuit l={l} onPlayer={onPlayer}/></details>
      {e.mega && <RetainTalks l={l} game={game}/>}
      {l.transactions.filter(t => t.season === l.season && t.type === 'transferred').map(t => <p key={t.playerId} className="muted"><PlayerLink id={t.playerId}>{l.players[t.playerId]!.name}</PlayerLink> → <TeamLink id={t.teamId}>{t.teamId}</TeamLink> · <Mentions>{t.note}</Mentions></p>)}
      {joining && <div className="banner"><span><strong>{joinNames(joining)} join this season.</strong> Before the mega auction they draft from the players nobody retained, up to {r.expansion.picks} each and at most {r.expansion.maxFromOneTeam} from your squad.</span></div>}
      {news.filter(t => t.type === 'retired').map(t => {
        const p = l.players[t.playerId]!, games = p.seasons.flatMap(clubLines).filter(s => s.teamId === l.userTeam);
        const titles = games.filter(s => l.history.some(h=>h.season===s.season && h.champion===l.userTeam)).length;
        return games.length ? <section className="club-card" key={p.id}>
          <h2>Farewell, <PName p={p} onOpen={onPlayer}/></h2>
          <p>{games.reduce((n,s)=>n+s.m,0)} matches for <TeamLink id={l.userTeam}>{l.userTeam}</TeamLink> · {games.reduce((n,s)=>n+s.runs,0)} runs · {games.reduce((n,s)=>n+s.wkts,0)} wickets · {titles} titles</p>
        </section> : null;
      })}
      {news.length > 0 && <div className="banner"><span><Mentions>{news.map((t) => `${l.players[t.playerId]!.name} ${t.type === 'retired' ? 'retired (simulated)' : 'reached the end of their deal'}`).join('. ')}</Mentions>.</span></div>}
      <div className="row"><button className="btn btn-line" onClick={() => { const s = suggestDecisions(l, l.userTeam).decisions; game.decide(s); if (!(e.mega ? s.retain : s.release).length) game.say(e.mega ? 'Suggestion: keep nobody. Nobody here is worth the retention costs.' : 'Suggestion: keep everyone.'); }}>Suggest</button><button className="btn btn-line" disabled={!chosen.size} onClick={() => game.decide({ retain: [], release: [] })}>Clear</button></div>
      <ul className="rows choose">
        {squad.map((p) => {
          const on = chosen.has(p.id);
          const s = p.seasons.find((x) => x.season === l.season - 1);
          return (
            <li key={p.id} className={on ? (e.mega ? 'keep' : 'gone') : ''}>
              <span className="r-rating">{overall(p)}</span>
              <span className="r-name"><PName p={p} onOpen={onPlayer} /><small>{ROLE_LABEL[p.role]}, {p.age}{e.mega && r.ipl && (capped(p) ? ' · Capped' : ' · Uncapped')}{change(p) && `, ${change(p)}`}. {s ? `${p.role === 'PACE' || p.role === 'SPIN' ? `${s.wkts} wickets` : p.role === 'AR' ? `${s.runs} runs, ${s.wkts} wickets` : `${s.runs} runs`} in ${s.m}` : 'Did not play'}</small></span>
              <span className="r-price">{e.mega ? (on ? formatCr(cost.get(p.id) ?? 0) : '') : `${formatCr(p.contract!.salary)}`}<small>{e.mega ? (on ? (l.career.agreements?.[p.id] ? 'agreed salary' : 'retention cost') : '') : `to ${p.contract!.until}`}</small></span>
              <button className="btn btn-line" aria-pressed={on} aria-label={`${e.mega ? (on ? 'Let go' : 'Retain') : on ? 'Keep' : 'Release'} ${p.name}`} disabled={!on && full} onClick={() => toggle(p.id)}>{e.mega ? (on ? 'Retained' : 'Retain') : on ? 'Released' : 'Release'}</button>
            </li>
          );
        })}
      </ul>
      <div className="dock"><div className="dock-in dock-one">
        {e.problems.length > 0 && <p className="dock-hint" role="alert">{e.problems.join(' ')}</p>}
        <p className="sum" aria-live="polite"><span>{formatCr(e.cap)} cap</span><span>less {formatCr(e.debit)} {e.mega ? 'retentions' : 'salaries'}</span><strong>{formatCr(e.after)} to spend</strong><span>{e.squadCount} kept, {e.openPlaces} places open</span></p>
        <button className="btn btn-main" disabled={e.problems.length > 0} onClick={() => setConfirm(true)}>Lock decisions</button>
      </div></div>
      {confirm && (
        <Dialog title="Lock these decisions?" onClose={() => setConfirm(false)}>
          <dl className="kv">
            <div><dt>Cap for {l.season}</dt><dd>{formatCr(e.cap)}</dd></div>
            <div><dt>{e.mega ? `Retaining ${e.kept.length}` : `Salaries for ${e.kept.length} kept`}</dt><dd>{e.debit ? `-${formatCr(e.debit)}` : formatCr(0)}</dd></div>
            <div><dt>Purse for the auction</dt><dd><strong>{formatCr(e.after)}</strong></dd></div>
            <div><dt>Held for a minimum squad</dt><dd>{formatCr(e.reserve)}</dd></div>
          </dl>
          <p>{e.leaving.length ? `${e.leaving.length} of your players go into the ${joining ? 'expansion draft and then the auction' : 'auction'} pool.` : 'Nobody leaves.'} {e.mega ? 'Retention costs are charged once, now.' : ''} You can’t change this afterwards.</p>
          <button className="btn btn-main btn-wide" autoFocus onClick={() => { setConfirm(false); game.lock(); }}>{joining ? 'Lock and go to the expansion draft' : 'Lock and open the auction pool'}</button>
        </Dialog>
      )}
    </div>
  );
}
