import type { AuctionSetup } from '../engine.ts';
import type { Role, TeamId } from '../types.ts';
import type { DynastyRules } from './rules.ts';

export type StyleId = 'win-now' | 'youth' | 'value' | 'stars';
export type Phase = 'auction' | 'season' | 'playoffs' | 'recap' | 'offseason' | 'draft';

/** Where a player's identity came from, and how the game chose the starting rating. */
export type Origin = 'retained-2027' | 'pool-2027' | 'late-2027' | 'newcomer' | 'prospect'; // 'prospect' only in saves from before the game stopped inventing players
export type RatingBasis = 'game-estimate' | 'role-based' | 'prospect';

export type Split = [balls: number, runs: number, outs: number, dots: number, boundaries: number];
export type Splits = Record<string, Split>;
export interface Stand { pair: [string,string]; runs: number; teamId: TeamId }
export interface SeasonStats extends ClubStats {
  /** Only needed when a player represented more than one club this season. */
  stints?: ClubStats[];
}
export interface ClubStats {
  firstWpa?:number; wpa?: number; clutchWpa?: number;
  splits?: Splits; catches?: number; salary?: number;
  season: number; teamId: TeamId;
  m: number; inn: number; runs: number; balls: number; outs: number; hs: number; fours: number; sixes: number;
  bowlBalls: number; conceded: number; wkts: number; bestW: number; bestR: number;
}
export interface Contract { teamId: TeamId; salary: number; since: number; until: number; via: 'opening' | 'auction' | 'retained' | 'signing' | 'free-agent' | 'draft' | 'renewal' | 'transfer' }

export interface Skills { powerplay: number; death: number; spin: number; pace: number }
export interface Profile {
  talent: { bat: number; bowl: number };
  skills: Skills;
  practice: Skills;
  clutch: boolean;
  confidence: number;
  streak: number;
  recovery: number;
  injuries: Omit<Injury, 'left'>[];
}
export interface Career {
  playoffEscrow?:number;
  staff?:Record<string,string>;
  staffDeals?:Record<string,{until:number,pay:number}>;
  departments?:Record<string,number>;
  clubs?: Record<string,{budget:number;academy:number;fans:number}>;
  academy: number;
  budget: number;
  spent: number;
  fans: number;
  scouts: string[];
  tradeBlock?: string[];
  agreements?: Record<string,number>;
  offers: Record<string, number>;
  toss: 'auto' | 'bat' | 'field';
}

export interface DPlayer {
  promise?:{games:number,year:number,club:string,release:boolean,broken?:boolean};
  spell?:string;
  duels?:Record<string,[number,number,number]>;
  load?:{date:string,stress:number};
  positions?:number[];
  training?:{focus:string,fitness:number,fielding:number};
  partner?:string;
  onLoan?:boolean;
  mood?: import('./morale.ts').Mood;
  international?: import('./international.ts').NationalLine[];
  nationalEnd?: number;
  circuitHistory?: Record<number,import('./development.ts').DomesticLine[]>;
  domestic?: import('./development.ts').DomesticLine[];
  profile: Profile;
  id: string; name: string; role: Role; overseas: boolean; country: string | null;
  /** The role exactly as the supplied file has it. Null for newcomers. */
  sourcedRole: string | null;
  origin: Origin; ratingBasis: RatingBasis; joined: number;
  /** Everything below is game-only. */
  age: number; bat: number; bowl: number; bowlStyle: 'pace' | 'spin' | null; potential: number; form: number;
  basePrice: number; availableAfter: string | null;
  contract: Contract | null; retired: number | null; unsigned: number;
  /** Out injured for his team's next few matches. Every injury heals over the offseason. */
  injury: Injury | null;
  /** The overall rating each season was played at. */
  ratings: [season: number, overall: number][];
  /** How the rating moved after each season, with the reason. */
  progress: Progress[];
  seasons: SeasonStats[];
}

/** Out injured: `left` is how many more of his team's matches he misses. */
export interface Injury { what: string; kind: 'short' | 'long'; matches: number; left: number; since: string }
/** One Impact Player swap: who came on, who went off, and before which innings. */
export interface ImpactSwap { teamId: TeamId; in: string; out: string; innings: 1 | 2 }
/** One season's rating change and why. */
/** Per-discipline grades are optional so earlier careers keep their original history. */
export interface GradeChange { from: number; to: number; development: number; coaching: number }
export interface Progress {
  season: number; from: number; to: number; why: string;
  bat?: GradeChange; bowl?: GradeChange;
}
export interface BatLine { id: string; r: number; b: number; f: number; s: number; how: string | null; by: string | null }
export interface BowlLine { id: string; b: number; r: number; w: number }
export interface Innings {
  teamId: TeamId; runs: number; wkts: number; balls: number; extras: number;
  analysis?: Record<string, Splits>; catches?: Record<string, number>; stand?: Stand;
  practice?: Record<string, Skills>;
  phases: { runs: number; wkts: number; balls: number }[];
  bat: BatLine[]; bowl: BowlLine[];
}
export interface MatchResult {
  rain?:{overs:number,par:number};
  odds?:number[];
  innings: [Innings, Innings]; winner: TeamId; margin: string;
  superOver: { runs: [number, number]; note: string } | null;
  recap?: string;
  best: string; conditions: string;
  /** Impact Player swaps, at most one a side. Missing in results from before the rule. */
  impact?: ImpactSwap[];
  /** Players hurt in this match. */
  injuries?: { id: string; teamId: TeamId; what: string; kind: 'short' | 'long'; matches: number }[];
}
export interface Fixture { id: string; stage: 'league' | string; round: number; date: string; home: TeamId; away: TeamId; result: MatchResult | null }

export interface TableRow {
  teamId: TeamId; rank: number; played: number; wins: number; losses: number; points: number;
  runsFor: number; ballsFor: number; runsAgainst: number; ballsAgainst: number; nrr: number;
}

export interface TeamSeason {
  coach?: string;
  id: TeamId; style: StyleId; purse: number;
  /** Ordered XI for the user. AI teams always pick automatically. */
  lineup: string[] | null;
  /** Up to five named Impact Player substitutes for the user. Null means picked automatically before each match. */
  subs: string[] | null;
}
export interface Transaction {
  exchange?: { id:string; from:string; fee:number };
  season: number; type: 'opening' | 'bought' | 'retained' | 'released' | 'expired' | 'retired' | 'signed' | 'newcomer' | 'prospect' | 'left' | 'drafted' | 'renewed' | 'transferred';
  playerId: string; teamId: TeamId | null; amount: number | null; note?: string;
}
export interface SeasonRecord {
  circuits?:import('./tours.ts').CircuitArchive[];
  ledger?:string[][];
  matches?: ReturnType<typeof import('./rivalry.ts').archiveMatch>[];
  payroll?: Record<string,[string,number]>;
  games?: [string,string,string][];
  stand?: Stand;
  season: number; champion: TeamId; runnerUp: TeamId; table: TableRow[];
  playoffs: { id: string; home: TeamId; away: TeamId; winner: TeamId; score: string }[];
  topBat: { playerId: string; teamId: TeamId; value: number } | null;
  topBowl: { playerId: string; teamId: TeamId; value: number } | null;
  board?: { profit: number; fans: number; bonus: number };
  user: { team?:TeamId; rank: number; note: string };
}
export interface RecordEntry { value: number; text: string; playerId: string | null; teamId: TeamId; season: number }
export type RecordKey = 'teamTotal' | 'lowTotal' | 'innings' | 'bowling' | 'seasonRuns' | 'seasonWickets';

export interface AuctionPlan { id: string; kind: 'mini' | 'mega'; season: number; seed: string; setup: AuctionSetup; setNames: Record<string, string> }
export interface DraftPick { teamId: TeamId; playerId: string | null; from: TeamId | null; cost: number; why: string }
/** An expansion draft in progress or just finished. `pool` is everyone let go by an existing team this offseason. */
export interface ExpansionDraft { teams: TeamId[]; order: TeamId[]; pool: { playerId: string; from: TeamId }[]; picks: DraftPick[] }
export interface OwnerNote { teamId: TeamId; text: string }

export interface TradeOffer {
  share?:number;
  clause?:'playoffs'|'title'|'appearances';
  bonus?:number;
  partner: TeamId;
  give: string[];
  get: string[];
  /** Net fee in lakh. Positive means the club sending "give" pays. */
  cash: number;
}
export interface TradeInquiry extends TradeOffer {
  id: string;
  round: number;
  deadline: number;
  /** Lowest net payment the sending club will accept for this exact package. */
  limit: number;
  reason: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired' | 'withdrawn';
}
export interface SeasonTrade extends TradeOffer {
  club: TeamId;
  reason?: string;
  season: number;
  date: string;
  /** Salary already earned by players who moved, before the trade took effect. */
  earned: Record<string, number>;
}

export type Assignment = {
minimum?:number;penalty?:number;
  guaranteed?: boolean;
  duty?: string;
  season: number;
  id: string;
  name: string;
  start: number;
  end?: number;
  bat: number;
  bowl: number;
  kind: 'loan' | 'promotion';
  source?: string;
};
export type Affiliate = {
  academy?: {id:string; year:number; start:number; level?:number; queued?:boolean}[];
  autoPass?:boolean;
  staff?: Record<string, string>;
  rehab?: Record<string, number>;
  rivals?: {
    team: string;
    club: string;
    index: number;
    id: string;
    name: string;
    year: number;
    bat: number;
    bowl: number;
    end?: number;
    start?:number;
    investment: number;
  }[];
  reserve?: number;
  deals?: Record<string, { pay: number; from: number; until: number }>;
  upgrades?: Record<string, number>;
  index: number;
  club: string;
  owner: string;
  joined: number;
  moves: Assignment[];
};
export interface League {
  negotiationLog?:{name:string,date:string,detail:string,year:number}[];
  placements?:Affiliate['rivals'];
  circuitDay?:{year:number,day:number};
  jerseys?:Record<string,Record<string,{number:number,retired?:number}>>;
  skipper?:{id:string,style:string};
  overs?:Record<string,[string,string]>;
  business?:Record<string,{capacity:number,year:number,bonus:number,fee:number}>;
  gmDeal?:{team:string,year:number,until:number,salary:number,mandate:string};
  national?:{country:string,ids:string[],captain:string,year:number};
  office?: {manual:string[], done?:string[], year?:number, log?:string[],read?:string[]};
  rights?:Record<string,{year:number,bid:number,ask:number,round:number,rival?:string,offers?:{team:string,amount:number}[],closed?:boolean,years?:number}>;
  ticket?:number;
  affiliate?:Affiliate;
  hirings?:{season:number,team:string,name:string,role:string,pay:number,until:number}[];
  bidLimits?:Record<string,number>;
  auctionReports?: import('./auctionReport.ts').AuctionReport[];
  previews?: import('./preview.ts').Preview[];
  trades?: SeasonTrade[];
  inquiries?: TradeInquiry[];
  career: Career;
  app: 'paddle-up-dynasty'; schema: number; id: string; name: string; revision: number;
  seed: string; dataId: string; rules: DynastyRules;
  userTeam: TeamId; season: number; phase: Phase;
  players: Record<string, DPlayer>;
  teams: Record<TeamId, TeamSeason>;
  fixtures: Fixture[];
  auction: AuctionPlan | null;
  draft: ExpansionDraft | null;
  /** Set while aging has been applied for `season` but decisions are still open. Guards against aging twice. */
  agedFor: number;
  /** The last season whose performance has moved the ratings. */
  developed: number;
  /** The user's open offseason choices: who to retain (mega) or release (mini). Saved as they are made. */
  decisions: { retain: string[]; release: string[] };
  notes: OwnerNote[];
  watch: string[];
  /** Career shortlist, independent of the current auction's bidding alerts. */
  shortlist?: string[];
  gmNotes?: { season: number; text: string }[];
  protectedPlayers?: string[];
  savedTrades?: (TradeOffer & { season: number })[];
  history: SeasonRecord[];
  transactions: Transaction[];
  records: Partial<Record<RecordKey, RecordEntry>>;
}
