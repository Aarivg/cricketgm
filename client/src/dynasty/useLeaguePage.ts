import { createContext, useContext, useLayoutEffect, useState } from 'react';
import { SOLO_ONLY } from '../util.ts';
import { leagueURL, readLeagueRoute, pagePath, type Page } from './routes.ts';

type Entry = {
  path: string;
  back: boolean;
  filters: Record<string, unknown>;
  scroll?: { x: number; y: number; tables: number[][]; expanded: boolean[] };
};
const Filters = createContext<Entry | null>(null);
export const PageState = Filters.Provider;

// Keep view preferences in the browser entry, separate from the simulation and export.
export function usePageState<T>(key: string, initial: T) {
  const entry = useContext(Filters);
  const state = useState<T>(() =>
    entry && Object.hasOwn(entry.filters, key) ? (entry.filters[key] as T) : initial,
  );
  const value = state[0];
  useLayoutEffect(() => {
    if (!entry) return;
    const changed = Object.hasOwn(entry.filters, key) && entry.filters[key] !== value;
    entry.filters[key] = value;
    if (changed && location.href === entry.path) history.replaceState({ leaguePage: entry }, '');
  }, [entry, key, value]);
  return state;
}

const tables = () =>
  document.querySelectorAll<HTMLElement>(
    '.gm-main .gm-scroll, .gm-main .scroll, .gm-main .gm-tabs, .gm-main .gm-strip',
  );
const details = () => document.querySelectorAll<HTMLDetailsElement>('.gm-main details');
function remember(entry: Entry) {
  if (location.href !== entry.path) return;
  entry.scroll = {
    x: scrollX,
    y: scrollY,
    tables: Array.from(tables(), (el) => [el.scrollLeft, el.scrollTop]),
    expanded: Array.from(details(), (el) => el.open),
  };
  history.replaceState({ leaguePage: entry }, '');
}
function readEntry() {
  const page: Page = readLeagueRoute(location, SOLO_ONLY)?.page ?? { kind: 'tab', tab: 'home' };
  const previous: Entry | undefined = history.state?.leaguePage;
  const entry: Entry =
    previous?.path === location.href ? previous : { path: location.href, back: false, filters: {} };
  return { entry, page };
}

export function useLeaguePage(id: string) {
  const [{ page, entry }, setView] = useState(readEntry);
  useLayoutEffect(() => {
    const prior = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    const pop = () => {
      if (location.href !== entry.path && readLeagueRoute(location, SOLO_ONLY)?.id === id) setView(readEntry());
    };
    const save = () => remember(entry);
    // Persist the outgoing entry even when the browser itself initiates Back or Forward.
    let timer: number | undefined;
    function changed() {
      if (timer === undefined)
        timer = window.setTimeout(() => {
          timer = undefined;
          save();
        }, 400);
    }
    const pos = entry.scroll;
    if (pos) {
      details().forEach((d, i) => {
        if (pos.expanded[i] !== undefined) d.open = pos.expanded[i];
      });
      tables().forEach((t, i) => {
        const p = pos.tables[i];
        if (p) t.scrollTo(p[0]!, p[1]!);
      });
    }
    window.scrollTo(pos?.x ?? 0, pos?.y ?? 0);
    save();
    const title = document.title;
    const heading = document.querySelector('.gm-main h1')?.textContent;
    if (heading) document.title = heading + ' · Cricket GM';
    window.addEventListener('popstate', pop);
    window.addEventListener('hashchange', pop);
    window.addEventListener('pagehide', save);
    window.addEventListener('scroll', changed, true);
    window.addEventListener('toggle', save, true);
    window.addEventListener('scrollend', save, true);
    return () => {
      document.title = title;
      history.scrollRestoration = prior;
      clearTimeout(timer);
      window.removeEventListener('popstate', pop);
      window.removeEventListener('hashchange', pop);
      window.removeEventListener('pagehide', save);
      window.removeEventListener('scroll', changed, true);
      window.removeEventListener('toggle', save, true);
      window.removeEventListener('scrollend', save, true);
    };
  }, [id, entry]);
  function visit(next: Page, replace = false) {
    if (pagePath(next) === pagePath(page)) return;
    remember(entry);
    const url = leagueURL(SOLO_ONLY, id, next);
    if (replace) history.replaceState(null, '', url);
    else history.pushState(null, '', url);
    setView({ page: next, entry: { path: location.href, filters: {}, back: !replace } });
  }
  const tab =
    page.kind === 'world'
      ? 'worldLeagues'
      : page.kind === 'international'
        ? 'nationalOffice'
        : page.kind === 'tab'
          ? page.tab
          : page.kind === 'team'
            ? 'table'
            : page.kind === 'player'
              ? 'roster'
              : page.kind === 'scorecard'
                ? 'fixtures'
                : 'home';
  return {
    page,
    entry,
    visit,
    tab,
    back: () => (entry.back ? history.back() : visit({ kind: 'tab', tab }, true)),
  };
}
