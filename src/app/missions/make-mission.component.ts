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
import { Router, RouterLink } from '@angular/router';
import { val } from '../auth/field';
import { MissionSourceBuild } from '../core/api.types';
import { messageOf } from '../core/errors';
import { GameApiService } from '../core/game-api.service';
import { createEngine } from '../game/engine/engine';
import { EngineHandle } from '../game/engine/types';
import { WorkbenchComponent } from '../game/workbench.component';

/** Second step: put faults into the copy, describe the problem and publish. */
@Component({
  selector: 'app-make-mission',
  imports: [RouterLink, WorkbenchComponent],
  host: { class: 'play' },
  template: `
    <header>
      <h1>Make a mission</h1>
      @if (source(); as s) {
        <p>
          Break this copy of “{{ s.name }}” by {{ s.username }}. The workspace itself stays as it
          is.
        </p>
      }
      <div class="user"><a class="btn" routerLink="/missions/new">Choose another machine</a></div>
    </header>
    <app-workbench kind="make" [build]="build">
      <form class="dm-form" (submit)="publish($event)">
        <label for="dm-title">Mission title</label>
        <input id="dm-title" maxlength="80" [value]="title()" (input)="title.set(val($event))" />
        <label for="dm-brief">What does the customer report?</label>
        <textarea
          id="dm-brief"
          maxlength="1000"
          placeholder="Describe what goes wrong, not where the fault is."
          [value]="brief()"
          (input)="brief.set(val($event))"
        ></textarea>
        <button class="btn pri" type="submit" [disabled]="busy() || !ready() || !described()">
          Publish mission
        </button>
        @if (error()) {
          <p class="err" role="alert">{{ error() }}</p>
        } @else if (ready() && !described()) {
          <p>Give it a title and describe the problem to publish it.</p>
        }
      </form>
    </app-workbench>
  `,
})
export class MakeMissionComponent implements AfterViewInit, OnDestroy {
  /** From the address, bound by the router. */
  readonly workspaceId = input.required<string>();

  private readonly api = inject(GameApiService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly val = val;
  protected readonly source = signal<MissionSourceBuild | null>(null);
  protected readonly title = signal('');
  protected readonly brief = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  /** The engine finds the machine broken in a way that can be noticed and repaired. */
  protected readonly ready = signal(false);
  protected readonly described = computed(
    () => this.title().trim().length >= 3 && this.brief().trim().length >= 5,
  );

  private engine: EngineHandle | null = null;
  protected readonly build = () => this.engine?.snapshot().data;
  private destroyed = false;

  async ngAfterViewInit() {
    try {
      const [catalog, source] = await Promise.all([
        this.api.catalog(),
        this.api.missionSource(this.workspaceId()),
      ]);
      if (this.destroyed) return;
      this.source.set(source);
      const data = { ...source.data, run: true };
      const nothing = () => undefined;
      this.engine = createEngine(this.host.nativeElement, {
        catalog,
        debug: { make: true, brief: '', source: data, data },
        initial: { mid: 'debug', saves: {} },
        progress: {},
        save: nothing,
        reset: nothing,
        missionChanged: nothing,
        passed: nothing,
        verdict: (_, ready) => this.ready.set(ready),
      });
    } catch (err) {
      if (!this.destroyed) this.error.set(messageOf(err));
    }
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.engine?.destroy();
  }

  protected async publish(e: Event) {
    e.preventDefault();
    const source = this.source();
    if (!this.engine || !source || this.busy() || !this.ready() || !this.described()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const { id } = await this.api.publishMission({
        workspaceId: source.id,
        version: source.version,
        title: this.title().trim(),
        brief: this.brief().trim(),
        data: this.engine.snapshot().data,
      });
      await this.router.navigate(['/missions', id]);
    } catch (err) {
      this.error.set(messageOf(err));
    } finally {
      this.busy.set(false);
    }
  }
}
