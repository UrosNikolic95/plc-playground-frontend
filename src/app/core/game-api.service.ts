import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { DebugMission, DebugMissionSummary, MissionSource, MissionSourceBuild, NewDebugMission, Catalog, MissionProgress, PassResult, PublicUser, Rankings, RankingKind, SaveData, Workspace, OwnSuggestion, ReviewedSuggestion, SuggestionStatus, OwnSkillPage, SkillPage, SkillProfileInput, SiteStats } from './api.types';

/** Save-queue keys: `ws:<id>` a free-build workspace, `dm:<id>` a repair of a debugging mission, otherwise a mission id. */
const WS = 'ws:';
const DM = 'dm:';

export const workspaceKey = (id: string) => WS + id;
export const repairKey = (id: string) => DM + id;

@Injectable({ providedIn: 'root' })
export class GameApiService {
  private readonly http = inject(HttpClient);

  catalog() {
    return firstValueFrom(this.http.get<Catalog>('/api/catalog'));
  }

  me() {
    return firstValueFrom(this.http.get<PublicUser>('/api/users/me'));
  }

  setCurrentMission(currentMissionId: string) {
    return firstValueFrom(this.http.patch<PublicUser>('/api/users/me', { currentMissionId }));
  }

  saves() {
    return firstValueFrom(this.http.get<Record<string, SaveData>>('/api/saves'));
  }

  /** Where a save-queue key is stored: a mission save, a workspace's build or a repair. */
  saveUrl(key: string) {
    if (key.startsWith(DM)) return `/api/debug-missions/${key.slice(DM.length)}/attempt`;
    return key.startsWith(WS) ? `/api/workspaces/${key.slice(WS.length)}/data` : `/api/saves/${key}`;
  }

  putSave(key: string, data: SaveData) {
    return firstValueFrom(this.http.put<unknown>(this.saveUrl(key), data));
  }

  deleteSave(key: string) {
    return firstValueFrom(this.http.delete<void>(this.saveUrl(key)));
  }

  progress() {
    return firstValueFrom(this.http.get<MissionProgress[]>('/api/progress'));
  }

  recordPass(missionId: string, stars: number) {
    return firstValueFrom(this.http.post<PassResult>(`/api/progress/${missionId}/pass`, { stars }));
  }

  workspaces() {
    return firstValueFrom(this.http.get<Workspace[]>('/api/workspaces'));
  }

  createWorkspace(name: string) {
    return firstValueFrom(this.http.post<Workspace>('/api/workspaces', { name }));
  }

  renameWorkspace(id: string, name: string) {
    return firstValueFrom(this.http.patch<Workspace>(`/api/workspaces/${id}`, { name }));
  }

  setWorkspaceChecks(id: string, passed: boolean) {
    return firstValueFrom(this.http.put<void>(`/api/workspaces/${id}/checks`, { passed }));
  }

  rankings(by: RankingKind) {
    return firstValueFrom(this.http.get<Rankings>('/api/rankings', { params: { by } }));
  }

  deleteWorkspace(id: string) {
    return firstValueFrom(this.http.delete<void>(`/api/workspaces/${id}`));
  }

  /* ---------- skills pages ---------- */

  mySkills() {
    return firstValueFrom(this.http.get<OwnSkillPage>('/api/skills/me'));
  }

  saveSkills(profile: SkillProfileInput) {
    return firstValueFrom(this.http.put<OwnSkillPage>('/api/skills/me', profile));
  }

  /** Anyone may read a page its owner made public. */
  skillsOf(username: string) {
    return firstValueFrom(this.http.get<SkillPage>(`/api/skills/${encodeURIComponent(username)}`));
  }

  /* ---------- debugging missions ---------- */

  debugMissions() {
    return firstValueFrom(this.http.get<DebugMissionSummary[]>('/api/debug-missions'));
  }

  solvedDebugMissions() {
    return firstValueFrom(this.http.get<string[]>('/api/debug-missions/solved'));
  }

  debugMission(id: string) {
    return firstValueFrom(this.http.get<DebugMission>(`/api/debug-missions/${id}`));
  }

  /** The player's repair so far; `data` is null before the first change. */
  repair(id: string) {
    return firstValueFrom(
      this.http.get<{ data: SaveData | null; solved: boolean }>(`/api/debug-missions/${id}/attempt`),
    );
  }

  recordRepair(id: string) {
    return firstValueFrom(this.http.post<void>(`/api/debug-missions/${id}/solve`, {}));
  }

  missionSources() {
    return firstValueFrom(this.http.get<MissionSource[]>('/api/debug-missions/sources'));
  }

  missionSource(id: string) {
    return firstValueFrom(this.http.get<MissionSourceBuild>(`/api/debug-missions/sources/${id}`));
  }

  publishMission(mission: NewDebugMission) {
    return firstValueFrom(this.http.post<{ id: string }>('/api/debug-missions', mission));
  }

  /** Its author or the developer only. */
  deleteMission(id: string) {
    return firstValueFrom(this.http.delete<void>(`/api/debug-missions/${id}`));
  }

  /* ---------- statistics ---------- */

  recordVisit() {
    return firstValueFrom(this.http.post<void>('/api/stats/visit', {}));
  }

  /** Developer only. */
  siteStats() {
    return firstValueFrom(this.http.get<SiteStats>('/api/stats'));
  }

  /* ---------- suggestions ---------- */

  suggest(text: string) {
    return firstValueFrom(this.http.post<OwnSuggestion>('/api/suggestions', { text }));
  }

  mySuggestions() {
    return firstValueFrom(this.http.get<OwnSuggestion[]>('/api/suggestions/mine'));
  }

  /** Developer only. */
  allSuggestions() {
    return firstValueFrom(this.http.get<ReviewedSuggestion[]>('/api/suggestions'));
  }

  /** Developer only. */
  setSuggestionStatus(id: string, status: SuggestionStatus) {
    return firstValueFrom(this.http.patch<ReviewedSuggestion>(`/api/suggestions/${id}`, { status }));
  }

  /** Developer only. */
  deleteSuggestion(id: string) {
    return firstValueFrom(this.http.delete<void>(`/api/suggestions/${id}`));
  }
}
