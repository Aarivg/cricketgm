import { createContext, useContext, useMemo, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { brand } from '../../../shared/data.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { SOLO_ONLY } from '../util.ts';
import { leagueURL, type Page } from './routes.ts';

type Navigation = { league: League; visit: (page: Page) => void; separate: boolean };
export const LeagueContext = createContext<Navigation | null>(null);
export const LeagueLinks = LeagueContext.Provider;
type Props = Omit<ComponentPropsWithoutRef<'a'>, 'href' | 'id' | 'onClick'> & { onClick?: () => void };
type EntityProps = Props & { id: string };

export function LeagueLink({
  to,
  children,
  onClick,
  className,
  target,
  ...props
}: Props & { to: Page; id?: string }) {
  const nav = useContext(LeagueContext);
  // The quick auction shares components with dynasty, but has no league pages.
  if (!nav)
    return onClick ? (
      <button aria-label={props['aria-label']} className={className} style={props.style} onClick={onClick}>
        {children}
      </button>
    ) : (
      <>{children}</>
    );
  const { league, visit, separate } = nav;
  if (
    (to.kind === 'team' && !Object.hasOwn(league.teams, to.id)) ||
    (to.kind === 'player' && !Object.hasOwn(league.players, to.id))
  )
    return <>{children}</>;
  const destination = target ?? (separate ? '_blank' : undefined);
  return (
    <a
      {...props}
      href={leagueURL(SOLO_ONLY, league.id, to)}
      target={destination}
      rel={destination === '_blank' ? 'noopener' : undefined}
      className={'league-link ' + (className ?? 'entity-name')}
      onClick={(event) => {
        event.stopPropagation();
        // Leave modified clicks, context menus, and browser tab handling native.
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          destination === '_blank'
        )
          return;
        event.preventDefault();
        if (onClick) onClick();
        else visit(to);
      }}
    >
      {children}
    </a>
  );
}

export function PlayerLink({ id, ...props }: EntityProps) {
  return <LeagueLink to={{ kind: 'player', id }} {...props} />;
}
export function TeamLink({ id, children, ...props }: Props & { id: string | null | undefined }) {
  if (!id) return <>{children}</>;
  return (
    <LeagueLink to={{ kind: 'team', id }} {...props}>
      {children ?? id}
    </LeagueLink>
  );
}
export function MatchLink({ id, year, ...props }: EntityProps & { year?: number }) {
  const nav = useContext(LeagueContext);
  return <LeagueLink to={{ kind: 'scorecard', id, year: year ?? nav?.league.season ?? 0 }} {...props} />;
}

type Mention = { name: string; page: Page };
// Text-only reports do not carry IDs. Match complete names only and skip ambiguous players.
export function mentionIndex(l: Pick<League, 'teams' | 'players'>) {
  const names = new Map<string, Page | null>();
  for (const p of Object.values(l.players))
    names.set(p.name, names.has(p.name) ? null : { kind: 'player', id: p.id });
  for (const id of Object.keys(l.teams)) {
    const page: Page = { kind: 'team', id };
    names.set(id, page);
    names.set(brand(id).name, page);
  }
  const index = new Map<string, Mention[]>();
  for (const [name, page] of names) {
    const first = name.match(/^[\p{L}\p{N}]+/u)?.[0];
    if (!page || !first) continue;
    const bucket = index.get(first) ?? [];
    bucket.push({ name, page });
    index.set(first, bucket);
  }
  for (const bucket of index.values()) bucket.sort((a, b) => b.name.length - a.name.length);
  return index;
}
const TextIndex = createContext<ReturnType<typeof mentionIndex> | null>(null);
export function LeagueMentions({ league, children }: { league: League; children: ReactNode }) {
  const index = useMemo(() => mentionIndex(league), [league.players, league.teams]);
  return <TextIndex.Provider value={index}>{children}</TextIndex.Provider>;
}
export function Mentions({ children }: { children: ReactNode }) {
  const index = useContext(TextIndex);
  if (typeof children !== 'string' || !index) return <>{children}</>;
  const result: ReactNode[] = [];
  let at = 0;
  for (const word of children.matchAll(/[\p{L}\p{N}]+/gu)) {
    if (word.index < at) continue;
    const match = index
      .get(word[0])
      ?.find(
        ({ name }) =>
          children.startsWith(name, word.index) && !/[\p{L}\p{N}]/u.test(children[word.index + name.length] ?? ''),
      );
    if (!match) continue;
    result.push(
      children.slice(at, word.index),
      <LeagueLink key={word.index} to={match.page}>
        {match.name}
      </LeagueLink>,
    );
    at = word.index + match.name.length;
  }
  return (
    <>
      {result}
      {children.slice(at)}
    </>
  );
}
