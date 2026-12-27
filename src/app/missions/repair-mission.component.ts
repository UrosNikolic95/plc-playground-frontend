import {
  AfterViewInit,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  OnDestroy,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { DebugMission } from '../core/api.types';
import { AuthService } from '../core/auth.service';
import { messageOf } from '../core/errors';
import { GameApiService, repairKey } from '../core/game-api.service';
import { SaveQueue, SaveState } from '../core/save-queue';
import { createEngine } from '../game/engine/engine';
import { EngineHandle } from '../game/engine/types';
import { WorkbenchComponent } from '../game/workbench.component';

const MID = 'debug';
const LABELS: Record<SaveState, string> = {
  saved: 'All changes saved',
  pending: 'Unsaved changes',
  saving: 'Saving…',
  error: 'Could not save: retrying on the next change',
};

/** A player repairs a machine another player broke. Guests may too, but nothing is kept. */
@Component({
  selector: 'app-repair-mission',
  imports: [RouterLink, WorkbenchComponent],
  host: { class: 'play' },
  template: `
    <header>
      <h1>Debugging mission</h1>
      <p>The machine worked until something went wrong. Find the faults and repair it.</p>
      <div class="user">
        @if (loadError()) {
          <span class="save error" role="alert">{{ loadError() }}</span>
        } @else if (member) {
          <span class="save" [class]="saveState()" aria-live="polite">{{ saveLabel() }}</span>
        } @else {
          <a class="btn" routerLink="/login">Log in to save your repair</a>
        }
        <a class="btn" routerLink="/missions">All player missions</a>
      </div>
    </header>
    <app-workbench kind="repair" [build]="build">
      @if (mission(); as m) {
        <h2 class="dm-title">{{ m.title }}</h2>
        <p class="dm-by">
          by {{ m.author }} · {{ m.faults }} {{ m.faults === 1 ? 'fault' : 'faults' }} · solved by
          {{ m.solvedBy }}
        </p>
        @if (solved()) {
          <p class="dm-ok" role="status">You have solved this mission.</p>
        } @else if (own()) {
          <p class="dm-by">Your own mission: repairing it does not count as solved.</p>
        }
        @if (solveError()) {
          <p class="dm-err" role="alert">{{ solveError() }}</p>
        }
      }
    </app-workbench>
  `,
})
export class RepairMissionComponent implements AfterViewInit, OnDestroy {
  /** From the address, bound by the router. */
  readonly id = input.required<string>();

  private readonly api = inject(GameApiService);
  private readonly auth = inject(AuthService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly member = this.auth.loggedIn();
  protected readonly mission = signal<DebugMission | null>(null);
  protected readonly solved = signal(false);
  protected readonly loadError = signal('');
  protected readonly solveError = signal('');
  protected readonly saveState = signal<SaveState>('saved');
  protected readonly saveLabel = computed(() => LABELS[this.saveState()]);
  protected readonly own = computed(
    () => this.member && this.mission()?.author === this.auth.user()?.username,
  );

  private engine: EngineHandle | null = null;
  protected readonly build = () => this.engine?.snapshot().data;
  private destroyed = false;
  private key = '';
  private readonly queue = new SaveQueue(this.api, (s) => this.saveState.set(s));
  private readonly onUnload = () => this.saveOnUnload();

  async ngAfterViewInit() {
    const id = this.id();
    this.key = repairKey(id);
    try {
      const [catalog, m, repair] = await Promise.all([
        this.api.catalog(),
        this.api.debugMission(id),
        this.member ? this.api.repair(id) : { data: null, solved: false },
      ]);
      if (this.destroyed) return;
      this.mission.set(m);
      this.solved.set(repair.solved);
      if (repair.data) this.queue.known(this.key, repair.data);
      this.engine = createEngine(this.host.nativeElement, {
        catalog,
        debug: { make: false, brief: m.brief, source: m.source, data: m.data },
        initial: { mid: MID, saves: repair.data ? { [MID]: repair.data } : {} },
        progress: {},
        save: (_, data) => {
          if (this.member) this.queue.put(this.key, data);
        },
        reset: () => {
          if (this.member) this.queue.reset(this.key);
        },
        missionChanged: () => undefined,
        passed: () => queueMicrotask(() => void this.recordRepair()),
      });
      if (this.member) addEventListener('beforeunload', this.onUnload);
    } catch (err) {
      if (!this.destroyed) this.loadError.set(messageOf(err));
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

  /** Saves first: the backend records a repair only for a build it holds. */
  private async recordRepair() {
    if (!this.member || this.own() || this.solved()) return;
    this.solveError.set('');
    try {
      await this.queue.flush();
      await this.api.recordRepair(this.id());
      this.solved.set(true);
      this.mission.update((m) => m && { ...m, solvedBy: m.solvedBy + 1 });
    } catch {
      this.solveError.set(
        'The repair works, but it could not be recorded. Reload the page to try again.',
      );
    }
  }

  /** HttpClient requests die with the page, so the last changes go out with keepalive. */
  private saveOnUnload() {
    if (!this.engine || !this.auth.loggedIn()) return;
    this.engine.snapshot();
    for (const [key, data] of this.queue.unsent())
      void fetch(this.api.saveUrl(key), {
        method: 'PUT',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.auth.token()}`,
        },
        body: JSON.stringify(data),
      });
  }
}
