import { Mentions } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import type { ReactNode } from 'react';

export function Grid({headers,rows}:{headers:string[];rows:ReactNode[][]}){
 const [limit,more]=usePageState('Grid.limit', 50);
 return !rows.length?<p className="muted">No results for this selection yet.</p>:<>
  <div className="gm-scroll gm-data"><table className="stats"><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead>
  <tbody>{rows.slice(0,limit).map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{typeof v === "string" ? <Mentions>{v}</Mentions> : v}</td>)}</tr>)}</tbody></table></div>
  {rows.length>limit&&<button className="btn btn-line" onClick={()=>more(limit+50)}>Show more ({rows.length-limit})</button>}
 </>;
}
