import type { CatalogMission, CatalogPart, MissionProgress, SaveData } from '../../core/api.types';

/** What the game engine needs from the Angular side. */
export interface EngineHost {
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
  /** The current build passed inspection (cost changed or it newly passed). */
  passed(missionId: string): void;
}

export interface EngineHandle {
  /** Stops the simulation loop and removes window listeners. */
  destroy(): void;
  /** Captures the current mission's state right now. */
  snapshot(): { mid: string; data: SaveData };
  /** Updates the stars shown in the mission chooser. */
  setProgress(progress: Record<string, MissionProgress>): void;
}
