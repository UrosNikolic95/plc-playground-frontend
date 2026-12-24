export interface CatalogPart {
  type: string;
  name: string;
  groupIndex: number;
  groupName: string;
  price: number;
  what: string;
  how: string;
  sortOrder: number;
}

export interface CatalogMission {
  id: string;
  name: string;
  budget: number;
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
}

export interface SavedWire {
  id: number;
  a: string;
  b: string;
  c: number;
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
  stars: number;
  cost: number;
}

export interface PassResult {
  missionId: string;
  stars: number;
  cost: number;
  improved: boolean;
  best: { stars: number; cost: number };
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
  cost: number;
}

/** A workspace a player shows on their skills page. */
export interface ShownWorkspace {
  id: string;
  name: string;
  passesChecks: boolean;
  cost: number;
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
