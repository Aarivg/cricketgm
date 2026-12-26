/**
 * Dynasty saves in IndexedDB. A league, its slot summary and its live auction are written in one transaction,
 * so a reload never finds half a save. Each write checks that no other tab has moved the dynasty on.
 */
import type { League } from '../../../shared/dynasty/types.ts';
import type { AuctionState } from '../../../shared/types.ts';

export interface Slot { id: string; name: string; userTeam: string; season: number; phase: string; titles: number; revision: number; updated: number; schema: number }
export class ConflictError extends Error {}

const NAME = 'paddleup-dynasty';
let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((ok, fail) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => { for (const s of ['slots', 'leagues', 'live']) req.result.createObjectStore(s); };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
    req.onblocked = () => fail(new Error('Storage is busy in another tab.'));
  }).catch((e: unknown) => { opening = null; throw e; });
  return opening;
}
async function tx<T>(mode: IDBTransactionMode, run: (get: (store: string) => IDBObjectStore, abort: (e: Error) => void) => IDBRequest<T> | void): Promise<T> {
  const db = await open();
  return new Promise<T>((ok, fail) => {
    const t = db.transaction(['slots', 'leagues', 'live'], mode);
    let why: Error | null = null;
    const req = run((s) => t.objectStore(s), (e) => { why = e; t.abort(); });
    t.oncomplete = () => ok(req ? req.result : (undefined as T));
    t.onabort = t.onerror = () => fail(why ?? t.error ?? new Error('The save was not written.'));
  });
}

export const listSlots = async (): Promise<Slot[]> => (await tx<Slot[]>('readonly', (s) => s('slots').getAll() as IDBRequest<Slot[]>)).sort((a, b) => b.updated - a.updated);
export const readLeague = (id: string) => tx<unknown>('readonly', (s) => s('leagues').get(id) as IDBRequest<unknown>);
export const readLive = (id: string) => tx<unknown>('readonly', (s) => s('live').get(id) as IDBRequest<unknown>);

/** `lastRevision` is what this tab last saved or loaded. Null means a brand new slot. */
export function writeLeague(l: League, lastRevision: number | null, live: AuctionState | null): Promise<void> {
  const slot: Slot = {
    id: l.id, name: l.name, userTeam: l.userTeam, season: l.season, phase: l.phase, revision: l.revision, schema: l.schema, updated: Date.now(),
    titles: l.history.filter((h) => h.champion === (h.user.team??l.userTeam)).length,
  };
  return tx<void>('readwrite', (s, abort) => {
    const check = s('slots').get(l.id) as IDBRequest<Slot | undefined>;
    check.onsuccess = () => {
      const now = check.result?.revision ?? null;
      if (now !== lastRevision) { abort(new ConflictError(now === null ? 'This dynasty was deleted in another tab.' : 'This dynasty was played on in another tab.')); return; }
      s('leagues').put(l, l.id);
      s('slots').put(slot, l.id);
      if (live) s('live').put(live, l.id); else s('live').delete(l.id);
    };
  });
}
export function writeLive(id: string, live: AuctionState, lastRevision: number): Promise<void> {
  return tx<void>('readwrite', (s, abort) => {
    const check = s('slots').get(id) as IDBRequest<Slot | undefined>;
    check.onsuccess = () => {
      if (check.result?.revision !== lastRevision) { abort(new ConflictError('This dynasty was played on in another tab.')); return; }
      s('live').put(live, id);
    };
  });
}
export const deleteSlot = (id: string) => tx<void>('readwrite', (s) => { for (const n of ['slots', 'leagues', 'live']) s(n).delete(id); });

/** Change only the stored name and revision. Leave any live auction intact. */
export function renameSlot(slot: Slot, name: string): Promise<void> {
  return tx<void>('readwrite', (store, abort) => {
    const read = store('leagues').get(slot.id) as IDBRequest<League | undefined>;
    read.onsuccess = () => {
      const league = read.result;
      if (!league || league.revision !== slot.revision) {
        abort(new ConflictError('This league changed in another tab. Refresh My leagues and try again.'));
        return;
      }
      const change = { name, revision: league.revision + 1 };
      store('leagues').put({ ...league, ...change }, slot.id);
      store('slots').put({ ...slot, ...change, updated: Date.now() }, slot.id);
    };
  });
}
