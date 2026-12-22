import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { useState } from 'react';
import { squadOf } from '../../../shared/dynasty/owners.ts';

export function Commissioner(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [enabled, enable] = useState(false),
    [id, select] = useState(''),
    [out, send] = useState(''),
    [target, pick] = useState('');
  if (l.phase !== 'season') return <p>God mode is available between regular season games.</p>;
  const p = l.players[id],
    pool = Object.values(l.players)
      .filter((x) => x.origin !== 'prospect')
      .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <section>
      <h2>God mode</h2>
      <label className="check">
        <input type="checkbox" checked={enabled} onChange={(e) => enable(e.target.checked)} />
        Enable commissioner edits for this page. Changes autosave. Export a backup first.
      </label>
      {enabled && (
        <>
          <h3>Player editor</h3>
          <select aria-label="Edit player" value={id} onChange={(e) => select(e.target.value)}>
            <option value="">Choose player</option>
            {pool.map((x) => (
              <option value={x.id} key={x.id}>
                {x.name} · {x.contract?.teamId ?? (x.retired ? 'Retired' : 'Free agent')}
              </option>
            ))}
          </select>
          {p && (
            <form
              key={id + l.revision}
              className="gm-filters"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                props.game.editPlayer(
                  id,
                  Object.fromEntries([...form].map(([k, v]) => [k, Number(v)])) as Record<string, number>,
                );
              }}
            >
              {Object.entries({
                age: p.age,
                bat: p.bat,
                bowl: p.bowl,
                potential: p.potential,
                ...(p.contract ? { salary: p.contract.salary, until: p.contract.until } : {}),
              }).map(([k, v]) => (
                <label key={k}>
                  {k}
                  <input name={k} type="number" step="any" required defaultValue={v} />
                </label>
              ))}
              {p.retired && (
                <label>
                  <input name="return" type="checkbox" value="1" />
                  Return as a free agent
                </label>
              )}
              <button className="btn btn-main">Apply edits</button>
            </form>
          )}
          <h3>Club funds and league rules</h3>
          <form
            className="gm-filters"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              props.game.editRules(+String(f.get('budget')), +String(f.get('cap')), +String(f.get('risk')));
            }}
          >
            <label>
              Club budget (lakh)
              <input type="number" name="budget" min="0" required defaultValue={l.career.budget} />
            </label>
            <label>
              Annual cap growth (lakh)
              <input type="number" name="cap" min="0" required defaultValue={l.rules.purse.growthPerSeasonLakh} />
            </label>
            <label>
              Injury chance (%)
              <input
                type="number"
                name="risk"
                min="0"
                step="any"
                max="100"
                required
                defaultValue={100 * l.rules.injuries.perMatch}
              />
            </label>
            <button className="btn btn-main">Update rules</button>
          </form>
          <h3>Force a legal swap</h3>
          <div className="gm-filters">
            <select aria-label="Send" value={out} onChange={(e) => send(e.target.value)}>
              <option value="">Send</option>
              {squadOf(l, l.userTeam).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
            <select aria-label="Receive" value={target} onChange={(e) => pick(e.target.value)}>
              <option value="">Receive</option>
              {pool
                .filter((x) => x.contract && x.contract.teamId !== l.userTeam)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.contract!.teamId}
                  </option>
                ))}
            </select>
            <button
              className="btn btn-main"
              disabled={!out || !target}
              onClick={() => {
                props.game.forceSwap(out, target);
                send('');
                pick('');
              }}
            >
              Force swap
            </button>
          </div>
          <h3>Control another team</h3>
          <div className="gm-filters">
            {Object.keys(l.teams)
              .filter((t) => t !== l.userTeam)
              .map((t) => (
                <button key={t} className="btn btn-line" onClick={() => props.game.switchClub(t)}>
                  {t}
                </button>
              ))}
          </div>
          <p>Switching clubs clears pending trade discussions. Available before the first game.</p>
        </>
      )}
    </section>
  );
}
