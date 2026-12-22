import type { LiveBall } from '../../../shared/dynasty/match.ts';
import type { League } from '../../../shared/dynasty/types.ts';

export const mark = (b: LiveBall) => b.wide ? 'Wd' : b.wicket ? 'W' : b.scored ? String(b.scored) : '•';

export function commentary(l: League, b: LiveBall, previous?: LiveBall) {
  const name = (id: string) => l.players[id]!.name;
  const bat = b.batter, bowl = b.bowler;
  const actor = bat ? name(bat.id) : b.teamId;
  const call = bowl ? name(bowl.id) + ' to ' + actor : 'Super Over ' + Math.floor((b.innings-1)/2) + ' · ' + b.teamId;
  const endOver = !b.wide && b.balls % 6 === 0;
  const left = (bat ? b.allocation??l.rules.season.maxOvers * 6 : 6) - b.balls;
  const chaseWon = b.target !== null && b.runs >= b.target;
  let line: string;
  if (b.wide) line = 'Wide. One extra and another delivery to bowl.';
  else if (b.wicket) {
    const dismissal = b.caughtBy ? (b.caughtBy === bowl?.id ? 'Caught and bowled' : 'Caught by ' + name(b.caughtBy)) :
      bat?.how === 'lbw' ? 'Given lbw' : bat?.how === 'run out' ? 'Run out' : 'Bowled';
    line = bat ? dismissal + '! ' + actor + ' goes for ' + bat.r + ' off ' + bat.b + '.' : 'Wicket! ' + b.wkts + ' down.';
  } else if (b.scored === 6) line = previous?.scored === 6 ? 'Back-to-back sixes!' : 'Six! ' + actor + ' clears the rope.';
  else if (b.scored === 4) line = (previous?.scored ?? 0) >= 4 ? 'Another boundary! Four more.' : 'Four! ' + actor + ' finds the boundary.';
  else if (b.scored === 3) line = 'They come back for three.';
  else if (b.scored === 2) line = b.balls % 2 ? 'Back for a second run.' : 'Two more to ' + actor + '.';
  else if (b.scored === 1) line = endOver && bat && left && !chaseWon ? actor + ' takes one to keep the strike.' :
    bat?.r === 1 ? actor + ' gets off the mark.' : previous?.scored === 1 ? 'Another single.' : 'One run to ' + actor + '.';
  else line = previous && !previous.scored && !previous.wicket ? 'Another dot ball.' : 'No run.';
  if (bat && b.scored && !b.wide && Math.floor(bat.r/50) > Math.floor((bat.r-b.scored)/50)) {
    line += ' ' + Math.floor(bat.r/50)*50 + ' for ' + actor + ' off ' + bat.b + ' balls.';
  }
  if (chaseWon) line += ' ' + b.teamId + ' reach the target!';
  else if (b.target && left > 0 && left <= 12 && b.wkts < (bat ? 10 : 2)) {
    const need = b.target - b.runs;
    line += need === 1 ? ' Scores level.' : ' ' + need + ' needed off ' + left + '.';
  } else if (endOver && bat && b.wkts < 10 && left > 0) {
    line +=
      ' ' +
      (b.balls === Math.round((b.allocation ?? 120) / 20) * 6
        ? 'Powerplay over.'
        : 'End of over ' + b.balls / 6 + '.');
  }
  return { call, line };
}
