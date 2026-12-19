import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Catalog, MissionProgress, PassResult, PublicUser, SaveData } from './api.types';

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

  putSave(missionId: string, data: SaveData) {
    return firstValueFrom(this.http.put<{ missionId: string; cost: number }>(`/api/saves/${missionId}`, data));
  }

  deleteSave(missionId: string) {
    return firstValueFrom(this.http.delete<void>(`/api/saves/${missionId}`));
  }

  progress() {
    return firstValueFrom(this.http.get<MissionProgress[]>('/api/progress'));
  }

  recordPass(missionId: string) {
    return firstValueFrom(this.http.post<PassResult>(`/api/progress/${missionId}/pass`, {}));
  }
}
