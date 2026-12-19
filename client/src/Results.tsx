import { useMemo, useState } from 'react';
import { RULES, TEAMS, player, team } from '../../shared/data.ts';
import { croreDigits, formatCr } from '../../shared/money.ts';
import { formatScore, resultDigest, scoreAuction, shareText, type TeamResult } from '../../shared/scoring.ts';
import type { GameView } from './game.ts';
import { DataNotice, Paddle, Roster, teamStyle } from './ui.tsx';
import { SOLO_ONLY, copyText, whatsappUrl } from './util.ts';

export function Results({ g }: { g: GameView }) {
  const results = useMemo(() => scoreAuction(g.auction), [g.auction]);
  const digest = useMemo(() => resultDigest(g.auction), [g.auction]);
  const mine = results.find((r) => r.teamId === g.me);
  const [open, setOpen] = useState<string | null>(g.me ?? results[0]!.teamId);
  const [copied, setCopied] = useState('');
  const text = shareText(results, g.me ?? results[0]!.teamId, SOLO_ONLY ? '' : location.origin).trim();
  const w = RULES.scoring.weights;

  return (
    <div className="results">
      <header className="bar"><span className="wordmark wordmark-s">IPL Dynasty</span><button className="btn btn-quiet" onClick={g.leave}>Back to home</button></header>
      <main>
        {mine && (
          <section className="verdict" style={teamStyle(mine.teamId)}>
            <Paddle id={mine.teamId} size="l" />
            <div>
              <h1>{mine.rank === 1 ? 'You won the auction' : `You finished #${mine.rank} of ${results.length}`}</h1>
              <p className="verdict-score"><span data-testid="my-score">{formatScore(mine.scoreTenths)}</span> out of 100</p>
              <p>{team(mine.teamId).name} bought {mine.boughtCount} for {formatCr(mine.spent)} and kept {formatCr(mine.purse)}.</p>
            </div>
            <div className="verdict-actions">
              {g.isHost ? <button className="btn btn-main" onClick={g.playAgain}>Play again</button> : <p className="muted">{g.hostName} can start another auction in this room.</p>}
              <button className="btn btn-line" onClick={async () => setCopied((await copyText(text)) ? 'Result copied.' : 'Copying is blocked here. Select the text below.')}>Copy result</button>
              <a className="btn btn-line" href={whatsappUrl(text)} target="_blank" rel="noreferrer">Share on WhatsApp</a>
            </div>
          </section>
        )}
        <p role="status" className="muted">{copied}</p>
        <div className="results-grid">
          <section>
            <h2>Final table</h2>
            <ol className="table" data-testid="table" data-digest={digest}>
              {results.map((r) => <Row key={r.teamId} r={r} g={g} open={open === r.teamId} onToggle={() => setOpen(open === r.teamId ? null : r.teamId)} />)}
            </ol>
          </section>
          <aside>
            <h2>How scores work</h2>
            <p>The same squads always get the same score. There is no luck and no season to play.</p>
            <dl className="weights">
              <div><dt>Roster quality, {w.quality}</dt><dd>Average rating of the best XI with up to {RULES.xiOverseasLimit} overseas players. {RULES.scoring.quality.floor} or less scores 0, {RULES.scoring.quality.ceiling} or more scores full marks.</dd></div>
              <div><dt>Auction gain, {w.gain}</dt><dd>How much the average of your best {RULES.scoring.gain.players} improved on the players you had retained. {RULES.scoring.gain.full} points better scores full marks, so a weak start is no handicap.</dd></div>
              <div><dt>Role balance, {w.balance}</dt><dd>How close the squad gets to 6 batters, 2 keepers, 5 all-rounders, 6 pace and 3 spin. Loses a fifth if no balanced XI is possible.</dd></div>
              <div><dt>Depth, {w.depth}</dt><dd>Average rating of the next {RULES.scoring.depth.benchSize} players, from {RULES.scoring.depth.floor} to {RULES.scoring.depth.ceiling}. Missing players count as zero.</dd></div>
              <div><dt>Auction value, {w.value}</dt><dd>What your buys are worth to the model against what you paid. Even money scores half.</dd></div>
            </dl>
            <h2>Share text</h2>
            <pre className="share" tabIndex={0}>{text}</pre>
            <p className="muted">Result code <code>{digest}</code>{g.resultDigest && (g.resultDigest === digest ? ', matches the server. Everyone in this room has the same table.' : ', does not match the server. Reload to resync.')}</p>
            <DataNotice />
          </aside>
        </div>
      </main>
    </div>
  );
}

function Row({ r, g, open, onToggle }: { r: TeamResult; g: GameView; open: boolean; onToggle: () => void }) {
  const t = TEAMS.get(r.teamId)!;
  const xi = new Set(r.xi);
  return (
    <li className={open ? 'open' : ''} style={teamStyle(r.teamId)} data-team={r.teamId} data-score={r.scoreTenths}>
      <button className="row-head" aria-expanded={open} onClick={onToggle}>
        <span className="rank">{r.rank}</span><Paddle id={r.teamId} size="s" />
        <span className="tr-text">{t.name}{g.owners[r.teamId] && <em> {g.owners[r.teamId]}</em>}<small><span>{r.squadCount} players, {r.overseasCount} overseas</span><span>₹{croreDigits(r.purse)} Cr left</span></small></span>
        <span className="score">{formatScore(r.scoreTenths)}</span>
      </button>
      {open && (
        <div className="row-body">
          <ul className="parts">
            {r.parts.map((p) => (
              <li key={p.key}><span className="part-top"><span>{p.label}</span><strong>{p.points.toFixed(1)} / {p.max}</strong></span>
                <span className="meter" aria-hidden="true"><i style={{ width: `${(p.points / p.max) * 100}%` }} /></span><small>{p.detail}</small></li>
            ))}
          </ul>
          <div className="two">
            <div><h3>Strengths</h3><ul>{r.strengths.map((s) => <li key={s}>{s}</li>)}</ul></div>
            <div><h3>Gaps</h3><ul>{r.gaps.map((s) => <li key={s}>{s}</li>)}</ul></div>
          </div>
          <dl className="facts">
            <div><dt>Auction spend</dt><dd>{formatCr(r.spent)}</dd></div>
            <div><dt>Purse left</dt><dd>{formatCr(r.purse)}</dd></div>
            <div><dt>Overseas</dt><dd>{r.overseasCount} of {RULES.maxOverseas}</dd></div>
          </dl>
          <p className="muted">Suggested XI, {r.xiOverseas} overseas: {r.xi.map((id) => player(id).name).join(', ')}.</p>
          <Roster state={g.auction.teams[r.teamId]!} highlight={xi} />
        </div>
      )}
    </li>
  );
}
