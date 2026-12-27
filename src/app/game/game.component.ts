import { AfterViewInit, Component, computed, ElementRef, inject, OnDestroy, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MissionProgress, SaveData, Workspace } from '../core/api.types';
import { AuthService } from '../core/auth.service';
import { messageOf } from '../core/errors';
import { GameApiService, workspaceKey } from '../core/game-api.service';
import { SaveQueue, SaveState } from '../core/save-queue';
import { createEngine } from './engine/engine';
import { EngineHandle } from './engine/types';
import { WorkbenchComponent } from './workbench.component';

const LABELS: Record<SaveState | 'loading', string> = {
  loading: 'Loading…',
  saved: 'All changes saved',
  pending: 'Unsaved changes',
  saving: 'Saving…',
  error: 'Could not save: retrying on the next change',
};

const FREE = 'free';
/** The free-build workspace last open on this device. */
const WS_KEY = 'plc-playground-workspace';

function storedWorkspace() {
  try {
    return localStorage.getItem(WS_KEY);
  } catch {
    return null;
  }
}

/**
 * The cabinet builder. The engine draws into this component's static
 * markup; this class loads the catalog and, for a logged-in player, the
 * saves and free-build workspaces, and persists the engine's changes.
 * A guest can play everything, but nothing they build is kept.
 */
@Component({
  selector: 'app-game',
  imports: [RouterLink, WorkbenchComponent],
  host: { class: 'play' },
  templateUrl: './game.component.html',
  // The ported markup relies on the spaces between inline elements.
  preserveWhitespaces: true,
})
export class GameComponent implements AfterViewInit, OnDestroy {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(GameApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Fixed when the page opens: logging in or out leaves this page. */
  protected readonly member = this.auth.loggedIn();

  protected readonly saveState = signal<SaveState | 'loading'>('loading');
  protected readonly saveLabel = computed(() => LABELS[this.saveState()]);
  protected readonly loadError = signal<string | null>(null);

  /** The open mission, so the free-build workspace bar can show. */
  protected readonly mid = signal('');
  protected readonly workspaces = signal<Workspace[]>([]);
  protected readonly wsId = signal<string | null>(null);
  protected readonly wsBusy = signal(false);
  protected readonly wsError = signal('');
  protected readonly currentWs = computed(() => this.workspaces().find((w) => w.id === this.wsId()) ?? null);

  private engine: EngineHandle | null = null;
  protected readonly build = () => this.engine?.snapshot().data;
  private destroyed = false;
  private progress: Record<string, MissionProgress> = {};
  /** Latest build of each workspace, including changes not yet sent. */
  private readonly wsData = new Map<string, SaveData | null>();
  private readonly queue = new SaveQueue(this.api, (s) => this.saveState.set(s));
  private readonly onUnload = () => this.saveOnUnload();

  async ngAfterViewInit() {
    try {
      const member = this.member ? await this.loadMember() : null;
      const catalog = await this.api.catalog();
      if (this.destroyed) return;
      this.engine = createEngine(this.host.nativeElement, {
        catalog,
        initial: member?.initial ?? { mid: 'm1', saves: {} },
        progress: this.progress,
        save: (mid, data) => this.save(mid, data),
        reset: (mid) => this.reset(mid),
        missionChanged: (mid) => {
          this.mid.set(mid);
          if (this.member) void this.api.setCurrentMission(mid).catch(() => undefined);
        },
        passed: (mid, stars) => {
          if (this.member && mid !== FREE) queueMicrotask(() => void this.recordPass(mid, stars));
        },
        verdict: (mid, passes) => {
          const id = this.wsId();
          if (this.member && mid === FREE && id) void this.api.setWorkspaceChecks(id, passes).catch(() => undefined);
        },
      });
      this.mid.set(this.engine.mid());
      if (this.member) {
        if (this.saveState() === 'loading') this.saveState.set('saved');
        addEventListener('beforeunload', this.onUnload);
      }
    } catch {
      if (!this.destroyed) this.loadError.set('Could not reach the server. Reload to try again.');
    }
  }

  ngOnDestroy() {
    this.destroyed = true;
    removeEventListener('beforeunload', this.onUnload);
    if (this.engine && this.member && this.auth.loggedIn()) {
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

  /* ---------- free-build workspaces ---------- */

  protected openWorkspace(id: string) {
    if (!this.engine || id === this.wsId()) return;
    this.engine.snapshot(); // keeps the open workspace's last changes
    this.wsId.set(id);
    this.remember(id);
    this.wsError.set('');
    this.engine.setSave(FREE, this.wsData.get(id) ?? null);
  }

  protected async newWorkspace() {
    const taken = new Set(this.workspaces().map((w) => w.name));
    let n = this.workspaces().length + 1;
    while (taken.has(`Workspace ${n}`)) n++;
    await this.wsAction(async () => {
      const ws = await this.api.createWorkspace(`Workspace ${n}`);
      this.workspaces.update((l) => [...l, ws]);
      this.wsData.set(ws.id, null);
      this.openWorkspace(ws.id);
    });
  }

  protected async rename(e: Event) {
    const input = e.target as HTMLInputElement;
    const ws = this.currentWs();
    const name = input.value.trim();
    if (!ws || name === ws.name) return;
    if (!name) {
      input.value = ws.name;
      return;
    }
    await this.wsAction(async () => {
      const r = await this.api.renameWorkspace(ws.id, name);
      this.workspaces.update((l) => l.map((w) => (w.id === ws.id ? { ...w, name: r.name } : w)));
    });
    input.value = this.currentWs()?.name ?? name;
  }

  protected async deleteWorkspace() {
    const ws = this.currentWs();
    if (!ws || this.workspaces().length < 2) return;
    if (!confirm(`Delete "${ws.name}"? Its build cannot be recovered.`)) return;
    await this.wsAction(async () => {
      // Send what is queued, then stop saving to it while the delete is under way.
      this.engine?.snapshot();
      await this.queue.flush();
      this.wsId.set(null);
      try {
        await this.api.deleteWorkspace(ws.id);
      } catch (err) {
        this.wsId.set(ws.id);
        throw err;
      }
      this.queue.forget(workspaceKey(ws.id));
      this.wsData.delete(ws.id);
      const rest = this.workspaces().filter((w) => w.id !== ws.id);
      this.workspaces.set(rest);
      this.wsId.set(rest[0].id);
      this.remember(rest[0].id);
      this.engine?.setSave(FREE, this.wsData.get(rest[0].id) ?? null);
    });
  }

  private async wsAction(job: () => Promise<void>) {
    this.wsBusy.set(true);
    this.wsError.set('');
    try {
      await job();
    } catch (err) {
      this.wsError.set(messageOf(err));
    } finally {
      this.wsBusy.set(false);
    }
  }

  private remember(id: string) {
    try {
      localStorage.setItem(WS_KEY, id);
    } catch {
      /* storage unavailable */
    }
  }

  /* ---------- saving ---------- */

  private async loadMember() {
    const [saves, me, progress, workspaces] = await Promise.all([
      this.api.saves(),
      this.api.me(),
      this.api.progress(),
      this.api.workspaces(),
    ]);
    this.auth.setUser(me);
    this.progress = Object.fromEntries(progress.map((p) => [p.missionId, p]));
    // The free build's save comes from the open workspace, not the missions' saves.
    delete saves[FREE];
    for (const [mid, data] of Object.entries(saves)) this.queue.known(mid, data);
    for (const ws of workspaces) {
      this.wsData.set(ws.id, ws.data);
      if (ws.data) this.queue.known(workspaceKey(ws.id), ws.data);
    }
    const open = workspaces.find((w) => w.id === storedWorkspace()) ?? workspaces[0];
    this.workspaces.set(workspaces);
    this.wsId.set(open?.id ?? null);
    if (open?.data) saves[FREE] = open.data;
    return { initial: { mid: me.currentMissionId, saves } };
  }

  /** Where a mission's build is stored: the free build goes to the open workspace. */
  private key(mid: string) {
    if (mid !== FREE) return mid;
    const id = this.wsId();
    return id ? workspaceKey(id) : null;
  }

  private save(mid: string, data: SaveData) {
    if (!this.member) return;
    const key = this.key(mid);
    if (!key) return;
    if (mid === FREE) this.wsData.set(this.wsId()!, data);
    this.queue.put(key, data);
  }

  private reset(mid: string) {
    if (!this.member) return;
    const key = this.key(mid);
    if (!key) return;
    if (mid === FREE) this.wsData.set(this.wsId()!, null);
    this.queue.reset(key);
  }

  /** Saves first: the backend records a pass only for a build it holds. */
  private async recordPass(mid: string, stars: number) {
    try {
      await this.queue.flush();
      const r = await this.api.recordPass(mid, stars);
      this.progress = { ...this.progress, [mid]: { missionId: mid, ...r.best } };
      this.engine?.setProgress(this.progress);
    } catch {
      /* scoring is best effort; the build itself is saved */
    }
  }

  /** HttpClient requests die with the page, so the last changes go out with keepalive. */
  private saveOnUnload() {
    if (!this.engine || !this.member || !this.auth.loggedIn()) return;
    this.engine.snapshot();
    const token = this.auth.token();
    for (const [key, data] of this.queue.unsent()) {
      void fetch(this.api.saveUrl(key), {
        method: 'PUT',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
      });
    }
  }
}
