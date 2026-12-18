/** Messages between browser and server. Everything a client sends is parsed with `clientMessage` first. */
import { z } from 'zod';
import type { PublicAuction } from './engine.ts';
import type { PaceId, TeamId } from './types.ts';

export const NAME_MAX = 18;
export const CODE_LENGTH = 5;
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const name = z.string().transform((s) => s.replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim()).pipe(z.string().min(1, 'Enter a display name.').max(NAME_MAX, `Keep the name to ${NAME_MAX} characters.`));
const code = z.string().transform((s) => s.trim().toUpperCase()).pipe(z.string().regex(new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`), 'Room codes are 5 letters or numbers.'));
const teamId = z.string().regex(/^[A-Z]{2,5}$/);
const lotId = z.string().regex(/^L\d{1,4}$/);
const id = z.string().regex(/^[\w-]{1,64}$/);

export const clientMessage = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('create'), name, teamId: teamId.nullable() }),
  z.strictObject({ type: z.literal('join'), code, name }),
  z.strictObject({ type: z.literal('rejoin'), code, token: id }),
  z.strictObject({ type: z.literal('claim'), teamId: teamId.nullable() }),
  z.strictObject({ type: z.literal('settings'), breaks: z.boolean(), pace: z.enum(['relaxed', 'standard', 'quick']) }),
  z.strictObject({ type: z.literal('start') }),
  z.strictObject({ type: z.literal('bid'), lotId, amount: z.number().int().positive().max(100_000), requestId: id }),
  z.strictObject({ type: z.literal('pass'), lotId }),
  z.strictObject({ type: z.literal('resume') }),
  z.strictObject({ type: z.literal('again') }),
  z.strictObject({ type: z.literal('leave') }),
  z.strictObject({ type: z.literal('sync') }),
]);
export type ClientMessage = z.infer<typeof clientMessage>;

export interface MemberView { id: string; name: string; teamId: TeamId | null; connected: boolean; isHost: boolean }
export interface RoomSnapshot {
  code: string;
  /** Goes up by at least one on every change. Clients drop anything older than what they have. */
  version: number;
  serverTime: number;
  phase: 'lobby' | 'auction' | 'results';
  members: MemberView[];
  settings: { breaks: boolean; pace: PaceId };
  auction: PublicAuction | null;
  /** Short digest of final rosters and scores, to confirm every client holds the same result. */
  resultDigest: string | null;
}
export type ServerMessage =
  | { type: 'welcome'; code: string; token: string; memberId: string }
  | { type: 'room'; room: RoomSnapshot }
  | { type: 'bidResult'; requestId: string; ok: boolean; code: string; message: string }
  | { type: 'error'; code: string; message: string };
