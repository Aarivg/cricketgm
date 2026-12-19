import { useState } from 'react';
import { DATASET, RULES } from '../../shared/data.ts';
import { formatCr } from '../../shared/money.ts';
import type { RoomClient, RoomView } from './room.ts';
import { GameSettings, Paddle, teamStyle } from './ui.tsx';
import { copyText, whatsappUrl } from './util.ts';

export function Lobby({ client, view, onLeave }: { client: RoomClient; view: RoomView; onLeave: () => void }) {
  const room = view.room!;
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  const me = room.members.find((m) => m.id === view.memberId);
  const host = room.members.find((m) => m.isHost);
  const link = `${location.origin}/room/${room.code}`;
  const claimed = room.members.filter((m) => m.teamId).length;
  const undecided = room.members.filter((m) => m.connected && !m.teamId);
  const invite = `Join my ${DATASET.season} mini-auction on IPL Dynasty. Room ${room.code}: ${link}`;

  return (
    <div className="lobby">
      <header className="bar"><span className="wordmark wordmark-s">IPL Dynasty</span><button className="btn btn-quiet" onClick={onLeave}>Leave room</button></header>
      <main className="lobby-grid">
        <section className="lobby-invite">
          <h1>Room <span className="room-code" aria-label={room.code.split('').join(' ')}>{room.code}</span></h1>
          <p className="link-line">{link}</p>
          <div className="row">
            <button className="btn btn-line" onClick={async () => { setCopied((await copyText(link)) ? 'yes' : 'no'); setTimeout(() => setCopied(null), 2500); }}>Copy link</button>
            <a className="btn btn-line" href={whatsappUrl(invite)} target="_blank" rel="noreferrer">Share on WhatsApp</a>
          </div>
          <p role="status" className="muted">{copied === 'yes' ? 'Link copied.' : copied === 'no' ? 'Copying is blocked here. Select the link above instead.' : ''}</p>

          <h2>In the room <span className="count">{room.members.length}</span></h2>
          <ul className="people">
            {room.members.map((m) => (
              <li key={m.id}>
                {m.teamId ? <Paddle id={m.teamId} size="s" /> : <span className="paddle-none" aria-hidden="true">?</span>}
                <span>{m.name}{m.id === view.memberId && ' (you)'}<small>{!m.connected ? 'Disconnected, seat held' : m.teamId ? DATASET.teams.find((t) => t.id === m.teamId)!.name : 'Choosing a franchise'}</small></span>
                {m.isHost && <span className="badge">Host</span>}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 id="claim">Claim a franchise</h2>
          <p className="muted">{10 - claimed} of 10 seats remaining. AI runs any franchise nobody claims.</p>
          <ul className="claim-list" aria-labelledby="claim">
            {DATASET.teams.map((t) => {
              const owner = room.members.find((m) => m.teamId === t.id);
              const mine = owner && owner.id === view.memberId;
              return (
                <li key={t.id} style={teamStyle(t.id)} className={mine ? 'claim mine' : owner ? 'claim taken' : 'claim'}>
                  <Paddle id={t.id} size="s" />
                  <span className="claim-text">{t.name}<small>{formatCr(t.purse)}, {t.retained.length} retained, {RULES.maxSquad - t.retained.length} open</small></span>
                  {mine ? <button className="btn btn-quiet" onClick={() => client.claim(null)}>Release</button>
                    : owner ? <span className="claim-owner">{owner.name}</span>
                      : <button className="btn btn-line" aria-label={`Claim ${t.name}`} onClick={() => client.claim(t.id)}>Claim</button>}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="lobby-start">
          <h2>Auction settings</h2>
          <GameSettings pace={room.settings.pace} breaks={room.settings.breaks} disabled={!me?.isHost} onChange={(pace, breaks) => client.settings(breaks, pace)} />
          {view.notice && <p key={view.notice.id} className="dock-hint" role="alert">{view.notice.text}</p>}
          {me?.isHost ? (
            <>
              <button className="btn btn-main btn-wide" disabled={undecided.length > 0} onClick={() => client.startAuction()}>Start auction</button>
              <p className="muted">{undecided.length ? `Waiting for ${undecided.map((m) => (m.id === view.memberId ? 'you' : m.name)).join(', ')} to claim a franchise.` : `AI will run the other ${10 - claimed}.`}</p>
            </>
          ) : <p>{host?.name ?? 'The host'} starts the auction when everyone is ready.</p>}
        </section>
      </main>
    </div>
  );
}
