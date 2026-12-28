export interface CatalogPart {
  type: string;
  name: string;
  groupIndex: number;
  groupName: string;
  what: string;
  how: string;
  sortOrder: number;
}

export interface CatalogMission {
  id: string;
  name: string;
  brief: string;
  isExample: boolean;
  sortOrder: number;
}

export interface Catalog {
  parts: CatalogPart[];
  missions: CatalogMission[];
}

export interface SavedItem {
  id: number;
  t: string;
  x: number;
  y: number;
  o?: Record<string, unknown>;
  /** Only in debugging missions: the part does not do its job. */
  broken?: boolean;
}

export interface SavedWire {
  id: number;
  a: string;
  b: string;
  c: number;
  /** Only in debugging missions: the wire is there but carries nothing. */
  burnt?: boolean;
}

/** One mission's layout, wiring, part settings, program and RUN/STOP state. */
export interface SaveData {
  items: SavedItem[];
  wires: SavedWire[];
  prog: string;
  run: boolean;
}

export interface MissionProgress {
  missionId: string;
  /** 1–3, for workmanship. */
  stars: number;
}

export interface PassResult {
  missionId: string;
  stars: number;
  improved: boolean;
  best: { stars: number };
}

export interface PublicUser {
  id: string;
  username: string;
  email: string | null;
  currentMissionId: string;
  /** May review suggestions. Missing in a user stored by an older version. */
  isDeveloper?: boolean;
}

export type SuggestionStatus = 'new' | 'planned' | 'done' | 'declined';

/** A suggestion as its sender sees it. Dates are ISO strings. */
export interface OwnSuggestion {
  id: string;
  text: string;
  status: SuggestionStatus;
  createdAt: string;
}

/** A suggestion as the developer sees it. */
export interface ReviewedSuggestion extends OwnSuggestion {
  username: string;
  updatedAt: string;
}

/** Site-wide usage, for the developer. */
export interface SiteStats {
  visits: number;
  apiCalls: number;
  /** When visits and API calls began to be counted (ISO string). */
  countingSince: string | null;
  registeredUsers: number;
  active7Days: number;
  active30Days: number;
  activeYear: number;
}

export interface Session {
  accessToken: string;
  user: PublicUser;
}

export interface MessageResponse {
  message: string;
}

/** A named free-build workspace; `data` is null while it is empty. */
export interface Workspace {
  id: string;
  name: string;
  data: SaveData | null;
  /** Whether it passed every free-build check when last open. */
  passesChecks: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A player-made debugging mission in the list. */
export interface DebugMissionSummary {
  id: string;
  title: string;
  brief: string;
  author: string;
  faults: number;
  solvedBy: number;
  createdAt: string;
}

export interface DebugMission extends DebugMissionSummary {
  /** The working machine, to compare a repair with. */
  source: SaveData;
  /** The faulty machine. */
  data: SaveData;
}

/** A working workspace, of any player, a mission can be made from. */
export interface MissionSource {
  id: string;
  name: string;
  username: string;
  mine: boolean;
  parts: number;
  wires: number;
}

export interface MissionSourceBuild {
  id: string;
  name: string;
  username: string;
  version: string;
  data: SaveData;
}

export interface NewDebugMission {
  workspaceId: string;
  version: string;
  title: string;
  brief: string;
  data: SaveData;
}

export type RankingKind = 'passed' | 'workspaces' | 'clean';

export interface RankingRow {
  rank: number;
  username: string;
  value: number;
}

export interface Rankings {
  by: RankingKind;
  rows: RankingRow[];
}

export interface SolvedMission {
  id: string;
  name: string;
  stars: number;
}

/** A workspace a player shows on their skills page. */
export interface ShownWorkspace {
  id: string;
  name: string;
  passesChecks: boolean;
  data: SaveData;
}

/** A skills page as visitors see it. */
export interface SkillPage {
  username: string;
  firstName: string;
  lastName: string;
  missions: SolvedMission[];
  missionTotal: number;
  passingWorkspaces: number;
  workspaces: ShownWorkspace[];
}

export interface OwnSkillPage {
  isPublic: boolean;
  page: SkillPage;
}

export interface SkillProfileInput {
  firstName: string;
  lastName: string;
  isPublic: boolean;
  workspaceIds: string[];
}
