import { Mentions } from './LeagueLinks.tsx';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import type { HubTab } from './Shell.tsx';
import { duties, dutyKeys, delegated } from '../../../shared/dynasty/office.ts';
import { inbox } from '../../../shared/dynasty/trades.ts';
import { pendingRight } from '../../../shared/dynasty/affiliate.ts';
import { board } from '../../../shared/dynasty/jobs.ts';
import { formatCr } from '../../../shared/money.ts';
import { teamName } from './parts.tsx';
type Props = { l: League; game: DynastyGame; go: (page: HubTab) => void };
type Mail = { id: string; title: string; body: string; page: HubTab; action: string; urgent: boolean };
export function messages(l: League) {
  const items: Mail[] = [];
  const push = (id: string, title: string, body: string, page: HubTab, action: string, urgent = false) =>
    items.push({ id: l.season + '-' + id, title, body, page, action, urgent });
  const r = pendingRight(l);
  if (r)
    push(
      'bid' + r.id,
      r.member.name + ' · matching rights',
      r.offers.map((o) => o.team + ' ' + formatCr(o.amount)).join(' · ') +
        ' · Respond before round ' +
        r.deadline +
        ' ends. Passing returns 10% to the affiliate on a sale.',
      'network',
      'Review',
      true,
    );
  for (const q of inbox(l))
    push(
      q.id,
      'Offer from ' + teamName(q.partner),
      q.reason + ' · Respond before round ' + q.deadline,
      'proposals',
      'Review',
      true,
    );
  if (l.phase === 'recap')
    push(
      'review',
      'Board review',
      board(l).fired ? 'Choose your next team.' : 'Review the season and your objectives.',
      'home',
      'Open review',
      true,
    );
  if (l.phase === 'offseason')
    push(
      'retain',
      'Retention window',
      'Review expiring deals before locking the squad.',
      'home',
      'Contracts',
      true,
    );
  if (l.phase === 'auction') push('auction', 'Auction preparation', 'Set target prices.', 'bidBoard', 'Bid board');
  if (l.phase === 'draft') push('draft', 'Expansion draft', 'Review eligible players.', 'home', 'Draft', true);
  for (const p of Object.values(l.players)) {
    if (p.contract?.teamId !== l.userTeam) continue;
    if (p.injury)
      push(
        'hurt' + p.id + p.profile.injuries.at(-1)?.since,
        p.name + ' · ' + p.injury.what,
        p.injury.left + ' matches remaining',
        'squad',
        'Lineup',
      );
    if (p.mood?.request)
      push(
        'move' + p.id,
        p.name + ' wants a move',
        'Review playing time or seek a trade.',
        'finder',
        'Find trade',
      );
  }
  if (l.affiliate?.owner === l.userTeam) {
    for (const [id, o] of Object.entries(l.rights ?? {}))
      if (o.year === l.season && !o.rival && !o.closed && o.bid && l.phase === 'season')
        push(
          'counter' + id + o.ask,
          'Affiliate counteroffer',
          'Agent requests ' + formatCr(o.ask) + ' per season.',
          'network',
          'Negotiate',
        );
    for (const m of l.affiliate.moves.filter((m) => m.season === l.season))
      push(
        m.kind + m.id + m.end,
        m.name + ' · ' + (m.end !== undefined ? 'Recalled' : m.kind === 'loan' ? 'On loan' : 'Promoted'),
        l.affiliate.club,
        'network',
        'View',
      );
  }
  if (l.office?.year === l.season)
    for (const text of l.office.log ?? [])
      if (!text.startsWith('Sent ') && !text.startsWith('Recalled '))
        push('staff' + text, text, 'Delegated to your staff', 'management', 'Preferences');
  const read = new Set(l.office?.read);
  return items.map((m) => ({ ...m, read: !m.urgent && read.has(m.id) }));
}
export function Inbox({ l, game, go, brief = false }: Props & { brief?: boolean }) {
  const all = messages(l),
    important = all.filter((m) => m.urgent),
    unread = all.filter((m) => !m.read && !m.urgent),
    old = all.filter((m) => m.read);
  const r = pendingRight(l);
  function row(m: (typeof all)[number]) {
    return (
      <div className={'letter' + (m.urgent ? ' decision' : '')} key={m.id}>
        <div>
          <strong><Mentions>{m.title}</Mentions></strong>
          <small><Mentions>{m.body}</Mentions></small>
        </div>
        <div className="mail-tools">
          {r && m.id === l.season + '-bid' + r.id && (
            <>
              {r.canMatch && (
                <button className="btn btn-main" onClick={() => game.promote(r.id, r.salary)}>
                  Match {formatCr(r.salary)}
                </button>
              )}
              <button className="btn btn-line" onClick={() => game.pass(r.id)}>
                Decline
              </button>
            </>
          )}
          <button
            className="linkish"
            onClick={() => {
              if (!m.urgent && !m.read) game.markRead([m.id]);
              go(m.page);
            }}
          >
            {m.action} →
          </button>
        </div>
      </div>
    );
  }
  return (
    <section className="gm-panel mailbox">
      <header>
        <h2>
          {brief ? 'Inbox' : 'Decisions'} · {important.length}
        </h2>
        {brief ? (
          <button className="linkish" onClick={() => go('inbox')}>
            View all →
          </button>
        ) : (
          !!unread.length && (
            <button className="linkish" onClick={() => game.markRead(unread.map((m) => m.id))}>
              Mark updates read
            </button>
          )
        )}
      </header>
      {!important.length && <p className="muted">No decisions pending.</p>}
      {(brief ? important.slice(0, 2) : important).map(row)}
      {!brief && (
        <>
          <h3>Updates · {unread.length}</h3>
          {unread.map(row)}
          {!!old.length && (
            <details>
              <summary>Read updates ({old.length})</summary>
              {old.map(row)}
            </details>
          )}
        </>
      )}
    </section>
  );
}
const links: Record<(typeof dutyKeys)[number], HubTab> = {
  lineup: 'squad',
  captain: 'trainingPlans',
  bowling: 'trainingPlans',
  training: 'trainingPlans',
  staff: 'staff',
  scouting: 'scoutSearch',
  sponsor: 'accounts',
  stadium: 'accounts',
  affiliate: 'network',
  academy: 'network',
  recovery: 'network',
  national: 'nationalOffice',
};
export function Management({ l, game, go }: Props) {
  const manual = l.office?.manual ?? dutyKeys;
  return (
    <section className="gm-panel manage">
      <header>
        <h2>Management preferences</h2>
        <div className="mail-tools">
          <button className="btn btn-line" onClick={() => game.management([])}>
            All automatic
          </button>
          <button className="btn btn-line" onClick={() => game.management(dutyKeys)}>
            All manual
          </button>
        </div>
      </header>
      <p>
        Saved for this league. Automatic staff may spend within the limits below. Opening decisions run before the
        first match. Switching to automatic clears custom selections in that area.
      </p>
      <p className="muted">
        You approve trades, promotions, retentions and auctions. Competition results, natural recovery and rivals
        always simulate. Manual control leaves existing plans in place with legal fallbacks.
      </p>
      {dutyKeys.map((k) => (
        <div className="letter" key={k}>
          <div>
            <button className="linkish" onClick={() => go(links[k])}>
              {duties[k][0]}
            </button>
            <small>{duties[k][1]}</small>
          </div>
          <select
            aria-label={duties[k][0]}
            value={delegated(l, k) ? 'auto' : 'manual'}
            onChange={(e) =>
              game.management(e.target.value === 'auto' ? manual.filter((x) => x !== k) : [...manual, k])
            }
          >
            <option value="auto">Automatic</option>
            <option value="manual">Manual</option>
          </select>
        </div>
      ))}
    </section>
  );
}
