import { AfterViewInit, Component, computed, ElementRef, inject, OnDestroy, signal } from '@angular/core';
import { MissionProgress } from '../core/api.types';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { GameApiService } from '../core/game-api.service';
import { SaveQueue, SaveState } from '../core/save-queue';
import { createEngine } from './engine/engine';
import { EngineHandle } from './engine/types';

const LABELS: Record<SaveState | 'loading', string> = {
  loading: 'Loading…',
  saved: 'All changes saved',
  pending: 'Unsaved changes',
  saving: 'Saving…',
  error: 'Could not save: retrying on the next change',
};

/**
 * The cabinet builder. The engine draws into this component's static
 * markup; this class loads the catalog and saves from the backend and
 * persists the engine's changes.
 */
@Component({
  selector: 'app-game',
  imports: [RouterLink],
  templateUrl: './game.component.html',
  // The ported markup relies on the spaces between inline elements.
  preserveWhitespaces: true,
})
export class GameComponent implements AfterViewInit, OnDestroy {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(GameApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly saveState = signal<SaveState | 'loading'>('loading');
  protected readonly saveLabel = computed(() => LABELS[this.saveState()]);
  protected readonly loadError = signal<string | null>(null);

  private engine: EngineHandle | null = null;
  private destroyed = false;
  private progress: Record<string, MissionProgress> = {};
  private readonly queue = new SaveQueue(this.api, (s) => this.saveState.set(s));
  private readonly onUnload = () => this.saveOnUnload();

  async ngAfterViewInit() {
    try {
      const [catalog, saves, me, progress] = await Promise.all([
        this.api.catalog(),
        this.api.saves(),
        this.api.me(),
        this.api.progress(),
      ]);
      if (this.destroyed) return;
      this.progress = Object.fromEntries(progress.map((p) => [p.missionId, p]));
      for (const [mid, data] of Object.entries(saves)) this.queue.known(mid, data);
      this.engine = createEngine(this.host.nativeElement, {
        catalog,
        initial: { mid: me.currentMissionId, saves },
        progress: this.progress,
        save: (mid, data) => this.queue.put(mid, data),
        reset: (mid) => this.queue.reset(mid),
        missionChanged: (mid) => void this.api.setCurrentMission(mid).catch(() => undefined),
        passed: (mid) => queueMicrotask(() => void this.recordPass(mid)),
      });
      if (this.saveState() === 'loading') this.saveState.set('saved');
      addEventListener('beforeunload', this.onUnload);
    } catch {
      if (!this.destroyed) this.loadError.set('Could not reach the server. Reload to try again.');
    }
  }

  ngOnDestroy() {
    this.destroyed = true;
    removeEventListener('beforeunload', this.onUnload);
    if (this.engine && this.auth.loggedIn()) {
      this.engine.snapshot();
      void this.queue.flush();
    }
    this.engine?.destroy();
    this.queue.dispose();
  }

  protected async logout() {
    if (this.engine) {
      this.engine.snapshot();
      await this.queue.flush();
    }
    this.auth.logout();
  }

  /** Saves first so the backend scores exactly the build that passed. */
  private async recordPass(mid: string) {
    try {
      await this.queue.flush();
      const r = await this.api.recordPass(mid);
      this.progress = { ...this.progress, [mid]: { missionId: mid, ...r.best } };
      this.engine?.setProgress(this.progress);
    } catch {
      /* scoring is best effort; the build itself is saved */
    }
  }

  /** HttpClient requests die with the page, so the last changes go out with keepalive. */
  private saveOnUnload() {
    if (!this.engine || !this.auth.loggedIn()) return;
    this.engine.snapshot();
    const token = this.auth.token();
    for (const [mid, data] of this.queue.unsent()) {
      void fetch(`/api/saves/${mid}`, {
        method: 'PUT',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
      });
    }
  }
}
