import { customDynasty, historical } from '../../../shared/dynasty/formats.ts';
import { randomId } from '../util.ts';
import type { League } from '../../../shared/dynasty/types.ts';
type Launch = { full: boolean; launch: (l: League) => void };
import { useState } from 'react';
import {
  customLeague,
  begin,
  clubs,
  level,
  market,
  reserve,
  remaining,
  roster,
  season,
  sell,
  starts,
  type Era,
} from '../../../shared/dynasty/era.ts';
const key = 'cricketgm.replay.v1';
export function EraMode({ full, launch }: Launch) {
  const [year, Y] = useState(2008),
    [club, C] = useState(''),
    [team, T] = useState(''),
    [bid, B] = useState(0);
  const [e, set] = useState<Era | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch {
      return null;
    }
  });
  const [warning, W] = useState('');
  function save(x: Era | null) {
    set(x);
    B(0);
    try {
      localStorage.setItem(key, JSON.stringify(x));
      W('');
    } catch {
      W('Storage unavailable. Keep this tab open.');
    }
  }
  const teams = clubs(year),
    view = team || e?.user || '';
  const pool = e ? market(e) : [],
    target = pool[0],
    last = e?.history.at(-1);
  return (
    <details className="gm-welcome" style={{ display: 'block' }}>
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
        Historical replay & custom leagues {e && ' · ' + e.user + ' ' + e.year}
      </summary>
      <p>
        Alternate history through 2026 · Separate browser autosave. Start with actual season appearances. Original
        franchises stay in your league. Players carry over when active the following year. Bid on new and returning
        players before simulating each season. Contracts carry over at the agreed price. Short historical squads
        borrow unsold players or surplus reserves for the season.
      </p>
      {warning}
      {!e ? (
        <>
          <div className="row">
            <select
              aria-label="Starting season"
              value={year}
              onChange={(a) => {
                Y(+a.target.value);
                C('');
              }}
            >
              {starts.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
            <select aria-label="Franchise" value={club || teams[0]} onChange={(a) => C(a.target.value)}>
              {teams.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <button
              className="btn btn-main"
              onClick={() => save(begin(year, club || teams[0]!, String(Date.now())))}
            >
              Start replay
            </button>
          </div>
          <p>
            Full dynasty uses normal save slots, auctions and live matches. Opening squads use recorded appearances
            with roster and salary adjustments. Original clubs remain and careers can diverge through 2026.
          </p>
          <button
            className="btn btn-main"
            disabled={full}
            onClick={() => {
              try {
                launch(historical(randomId(), year, club || teams[0]!));
              } catch (err) {
                W(String(err));
              }
            }}
          >
            Start historical dynasty
          </button>
          <Studio save={save} full={full} launch={launch} />
        </>
      ) : (
        <>
          <h3 style={{ borderLeft: '5px solid ' + (e.custom?.color ?? '#1269ca'), paddingLeft: 8 }}>
            {e.user} · {e.year} · ₹{remaining(e, e.user).toFixed(0)}L available
          </h3>
          {e.lastBid && <p role="status">{e.lastBid}</p>}
          {target && (
            <div>
              Next of {pool.length} · {target.name} {target.role} · {level(target, e.year)} OVR · ₹
              {reserve(e, target)}L reserve
              <div className="row">
                <input
                  aria-label="Bid ceiling in lakh"
                  type="number"
                  min={0}
                  value={bid}
                  onChange={(a) => B(+a.target.value)}
                />
                <button className="btn btn-line" onClick={() => save(sell(e, target, bid))}>
                  {bid ? 'Bid up to ₹' + bid + 'L' : 'Pass'}
                </button>
              </div>
            </div>
          )}
          <div className="row">
            {!e.done && (
              <button className="btn btn-main" onClick={() => save(season(e))}>
                {target ? 'Pass remaining and simulate' : 'Simulate season'}
              </button>
            )}
            <button
              className="btn btn-line"
              onClick={() => {
                if (confirm('Delete this replay?')) {
                  T('');
                  save(null);
                }
              }}
            >
              Delete replay
            </button>
          </div>
          {e.custom && (
            <p>
              {e.custom.spots} playoff places · {e.custom.rounds} rounds ·{' '}
              {e.custom.tiers
                ? 'Two divisions, one promoted and one relegated annually. Top flight listed first.'
                : 'Single division'}{' '}
              · Ends in 2036
            </p>
          )}
          {last && (
            <p>
              {last.year} final · {last.final} · <strong>{last.champ} won</strong>
              <br />
              {last.table.map((t) => t.club + ' ' + t.w + '–' + (t.g - t.w)).join(' · ')}
            </p>
          )}
          {e.history.map((h) => h.year + ' ' + h.champ).join(' / ')}
          <h3>
            <select aria-label="View roster" value={view} onChange={(a) => T(a.target.value)}>
              {e.teams.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>{' '}
            Squad
          </h3>
          <div style={{ overflow: 'auto', maxHeight: 360 }}>
            <table style={{ width: '100%', textAlign: 'left' }}>
              <thead>
                <tr>
                  {['Player', 'Role', 'Age', 'OVR', '₹L'].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {roster(e, view).map((p) => (
                  <tr key={p.id}>
                    <td>
                      {p.name}
                      {p.overseas ? ' ✈' : ''}
                    </td>
                    <td>{p.role}</td>
                    <td>
                      {e.year - p.born}
                      {p.estimated ? '*' : ''}
                    </td>
                    <td>{level(p, e.year)}</td>
                    <td>
                      {e.fees[p.id]}
                      {!p.salary[e.year] ? '*' : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="muted">
        * Estimated age or price. Roles, ratings, budgets and bids are modeled. Season results use XI strength,
        balance and home advantage. Ties in wins use strength. Data from{' '}
        <a href="https://cricsheet.org/">Cricsheet</a> and the{' '}
        <a href="https://github.com/iplt20players/ipl-auction-dataset">IPL auction dataset</a>.
      </p>
    </details>
  );
}

function Studio({ save, full, launch }: Launch & { save: (e: Era) => void }) {
  const [error, report] = useState('');
  const [text, N] = useState(clubs(2026).join(', ')),
    [cap, C] = useState(12000),
    [tiers, T] = useState(false),
    [rounds, R] = useState(2),
    [spots, S] = useState(4),
    [color, K] = useState('#1666bc'),
    [expand, E] = useState(false),
    [retain, H] = useState(3);
  const teams = text
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  const valid =
    teams.length >= 8 &&
    teams.length <= 20 &&
    new Set(teams).size === teams.length &&
    teams.every((x) => !['-', 'EXP 1', 'EXP 2'].includes(x) && x.length <= 25) &&
    cap >= 5000 &&
    cap <= 30000 &&
    Number.isInteger(cap) &&
    spots <= (tiers ? Math.ceil(teams.length / 2) : teams.length) &&
    (!expand || teams.length <= 18);
  return (
    <details>
      <summary style={{ cursor: 'pointer', margin: '12px 0' }}>Create custom league · 2027</summary>
      <p>
        Enter 8–20 distinct team names, separated by commas. You manage the first. Keep your top domestic players,
        then draft an XI in alternating order each year. Bid for depth from the remaining pool of real players.
        This simulation ends in 2036.
      </p>
      <textarea
        aria-label="Club names"
        style={{ width: '100%' }}
        value={text}
        onChange={(a) => N(a.target.value)}
      />
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <label>
          Club colour <input type="color" value={color} onChange={(a) => K(a.target.value)} />
        </label>
        <label>
          Cap (₹L){' '}
          <input
            style={{ width: 90 }}
            type="number"
            min={5000}
            max={30000}
            value={cap}
            onChange={(a) => C(+a.target.value)}
          />
        </label>
        <label>
          Rounds{' '}
          <select value={rounds} onChange={(a) => R(+a.target.value)}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Playoffs{' '}
          <select value={spots} onChange={(a) => S(+a.target.value)}>
            {[4, 6, 8].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Retain{' '}
          <select value={retain} onChange={(a) => H(+a.target.value)}>
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={tiers} onChange={(a) => T(a.target.checked)} /> Promotion & relegation
        </label>
        <label>
          <input type="checkbox" checked={expand} onChange={(a) => E(a.target.checked)} /> Expand by two in 2029
        </label>
        <button
          className="btn btn-main"
          disabled={!valid}
          onClick={() =>
            save(customLeague({ teams, cap, rounds, spots, color, tiers, expand, retain }, String(Date.now())))
          }
        >
          Start custom league
        </button>
        <button
          className="btn btn-main"
          disabled={!valid || full}
          onClick={() => {
            try {
              launch(customDynasty(randomId(), { teams, cap, rounds, spots, color, tiers, expand, retain }));
            } catch {
              report('Check club names and settings. Use short names without punctuation.');
            }
          }}
        >
          Start custom dynasty
        </button>
        <p>
          Full dynasty starts with an open auction in 2027. Retention sets the mega-auction limit. Promotion swaps
          one team each season. {error}
        </p>
        {!valid && (
          <p>Check unique club names, cap (5,000–30,000), expansion room and top division playoff count.</p>
        )}
      </div>
    </details>
  );
}
