import type { CatalogMission, CatalogPart, MissionProgress, SaveData } from '../../core/api.types';

/** What the game engine needs from the Angular side. */
export interface EngineHost {
  /**
   * Operating only: the page has no editing controls, nothing can be placed,
   * moved, wired or set, and `save` is never called.
   */
  view?: boolean;
  /**
   * A debugging mission, open under the mission id "debug". With `make` its
   * author puts faults into the working `source` (only wiring, burning and
   * breaking; `verdict` tells when it can be published). Otherwise a player
   * repairs `data` until it behaves like `source`.
   */
  debug?: { make: boolean; brief: string; source: SaveData; data: SaveData };
  catalog: { parts: CatalogPart[]; missions: CatalogMission[] };
  /** Saved state to start from: the open mission and every mission's save. */
  initial: { mid: string; saves: Record<string, SaveData> };
  /** Best result per mission id. */
  progress: Record<string, MissionProgress>;
  /** Called on every change; the host debounces and sends it to the backend. */
  save(missionId: string, data: SaveData): void;
  /** "Restart from the beginning" was pressed. */
  reset(missionId: string): void;
  /** The player opened another mission or example. */
  missionChanged(missionId: string): void;
  /** The current build passed inspection, newly or with another number of stars (1–3, for workmanship). */
  passed(missionId: string, stars: number): void;
  /** Whether the open build passes every check; called when that changes or another build opens. */
  verdict?(missionId: string, passes: boolean): void;
}

export interface EngineHandle {
  /** Stops the simulation loop and removes window listeners. */
  destroy(): void;
  /** Captures the current mission's state right now. */
  snapshot(): { mid: string; data: SaveData };
  /** The open mission or example. */
  mid(): string;
  /** Replaces a mission's save (null: its start layout), reloading it if it is open. */
  setSave(missionId: string, data: SaveData | null): void;
  /** Updates the stars shown in the mission chooser. */
  setProgress(progress: Record<string, MissionProgress>): void;
}
