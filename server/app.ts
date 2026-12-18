import { randomInt } from 'node:crypto';
import type { Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { RULES } from '../shared/data.ts';
import { CODE_ALPHABET, CODE_LENGTH, clientMessage, type ServerMessage } from '../shared/protocol.ts';
import { Room, RoomError, type Connection, type RoomTimings } from './room.ts';

const MESSAGES_PER_SECOND = 20;
const ROOMS_PER_SOCKET = 5;

export interface Hub { rooms: Map<string, Room>; close(): void }

/** Attaches the multiplayer endpoint at /ws to an HTTP server. */
export function attachMultiplayer(server: Server, opts: { timings?: RoomTimings; allowedOrigins?: string[] } = {}): Hub {
  const rooms = new Map<string, Room>();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

  server.on('upgrade', (req, socket, head) => {
    if (new URL(req.url ?? '/', 'http://x').pathname !== '/ws') return; // leave other upgrades (dev reload) alone
    const origin = req.headers.origin;
    if (opts.allowedOrigins?.length && (!origin || !opts.allowedOrigins.includes(origin))) {
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  const newCode = (): string => {
    for (;;) {
      const code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
      if (!rooms.has(code)) return code;
    }
  };

  const alive = new WeakMap<WebSocket, boolean>();
  wss.on('connection', (ws) => {
    alive.set(ws, true);
    ws.on('pong', () => alive.set(ws, true));
    ws.on('error', () => ws.terminate());
    const conn: Connection = {
      send: (m: ServerMessage) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); },
      close: (code, reason) => ws.close(code, reason),
    };
    let seat: { room: Room; member: ReturnType<Room['join']> } | null = null;
    let windowStart = 0, count = 0, created = 0;

    ws.on('message', (data, isBinary) => {
      const now = Date.now();
      if (now - windowStart > 1000) { windowStart = now; count = 0; }
      if (++count > MESSAGES_PER_SECOND) {
        if (count > MESSAGES_PER_SECOND * 5) ws.close(4008, 'Too many messages');
        else if (count === MESSAGES_PER_SECOND + 1) conn.send({ type: 'error', code: 'SLOW_DOWN', message: 'Too many requests. Wait a second.' });
        return;
      }
      try {
        if (isBinary) throw new RoomError('BAD_MESSAGE', 'Message not understood.');
        let raw: unknown;
        try { raw = JSON.parse(String(data)); } catch { throw new RoomError('BAD_MESSAGE', 'Message not understood.'); }
        const parsed = clientMessage.safeParse(raw);
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          const friendly = issue && ['name', 'code'].includes(String(issue.path[0]));
          throw new RoomError('BAD_MESSAGE', friendly ? issue.message : 'Message not understood.');
        }
        const msg = parsed.data;
        if (msg.type === 'create' || msg.type === 'join' || msg.type === 'rejoin') {
          if (seat) throw new RoomError('NOT_ALLOWED', 'You are already in a room.');
          if (msg.type === 'create') {
            if (rooms.size >= RULES.room.maxRooms || ++created > ROOMS_PER_SOCKET) throw new RoomError('BUSY', 'No more rooms can be opened right now. Try again shortly.');
            const room = new Room(newCode(), opts.timings);
            rooms.set(room.code, room);
            seat = { room, member: room.join(msg.name, conn, msg.teamId) };
          } else {
            const room = rooms.get(msg.code);
            if (!room) throw new RoomError('NO_ROOM', `No open room has the code ${msg.code}.`);
            seat = { room, member: msg.type === 'join' ? room.join(msg.name, conn) : room.rejoin(msg.token, conn) };
          }
          return;
        }
        if (!seat) throw new RoomError('NOT_IN_ROOM', 'Join a room first.');
        if (msg.type === 'leave') { const { room, member } = seat; seat = null; room.leave(member); ws.close(1000, 'Left'); return; }
        seat.room.handle(seat.member, msg);
      } catch (e) {
        if (e instanceof RoomError) conn.send({ type: 'error', code: e.code, message: e.message });
        else { console.error(e); conn.send({ type: 'error', code: 'SERVER', message: 'Something went wrong on the server. Try again.' }); }
      }
    });
    ws.on('close', () => { if (seat) seat.room.disconnected(seat.member, conn); });
  });

  // Heartbeat finds dead phones; the sweep clears rooms nobody came back to.
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.get(ws)) { ws.terminate(); continue; }
      alive.set(ws, false);
      ws.ping();
    }
    for (const [code, room] of rooms) {
      if (room.emptySince !== null && Date.now() - room.emptySince > RULES.room.emptyRoomTtlMs) { room.dispose(); rooms.delete(code); }
    }
  }, 15_000);

  return {
    rooms,
    close() { clearInterval(beat); for (const r of rooms.values()) r.dispose(); rooms.clear(); for (const ws of wss.clients) ws.terminate(); wss.close(); },
  };
}
