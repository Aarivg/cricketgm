import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import {Grid} from './Grid.tsx';
import {PName} from './parts.tsx';
import {attributes} from '../../../shared/dynasty/development.ts'
export function TrainingPlans(props:{l:League;game:DynastyGame;onPlayer:(id:string)=>void}){
const {l}=props;

return <section className="gm-panel"><h2>Training plans</h2><p>Skill gains depend on playing time. Fitness and fielding work carry into the next season.</p><Grid headers={['Player','Age','Bat','Bowl','Fitness','Fielding','Focus']} rows={Object.values(l.players).filter(p=>p.contract?.teamId===l.userTeam).map(p=>[<PName p={p} onOpen={props.onPlayer}/>,p.age,p.bat,p.bowl,attributes(p).fitness,attributes(p).fielding,<select aria-label={p.name+' focus'} value={p.training?.focus??'Balanced'} onChange={e=>props.game.trainPlayer(p.id,e.target.value)}>{['Balanced','Batting','Bowling','Fitness','Fielding','Weakness'].map(t=><option key={t}>{t}</option>)}</select>])}/></section>}
