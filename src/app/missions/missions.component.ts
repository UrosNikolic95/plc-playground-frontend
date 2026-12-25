import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DebugMissionSummary } from '../core/api.types';
import { AuthService } from '../core/auth.service';
import { messageOf } from '../core/errors';
import { GameApiService } from '../core/game-api.service';

/** Debugging missions made by players, for everyone to solve. */
@Component({
  selector: 'app-missions',
  imports: [RouterLink],
  template: `
    <main class="rank">
      <div class="rank-top">
        <h1>Player missions</h1>
        <a class="btn" routerLink="/">Back to the cabinet</a>
      </div>
      <p class="note">
        Machines that worked until another player put faults in them: burnt or wrong wires, broken
        lamps, switches and motors. Find the faults and repair the machine.
      </p>
      <a class="btn pri" routerLink="/missions/new">Make a mission</a>
      @if (error()) {
        <p class="err" role="alert">{{ error() }}</p>
      }
      @if (missions(); as list) {
        <ul class="dm-list">
          @for (m of list; track m.id) {
            <li>
              <div>
                <h2>{{ m.title }}</h2>
                <small
                  >by {{ m.author }} · {{ m.faults }} {{ m.faults === 1 ? 'fault' : 'faults' }} ·
                  solved by {{ m.solvedBy }}</small
                >
                @if (solved().has(m.id)) {
                  <span class="badge pass">Solved</span>
                }
                <p>{{ m.brief }}</p>
              </div>
              <div class="acts">
                @if (m.author === me() || developer()) {
                  <button class="btn" type="button" (click)="remove(m)">Delete</button>
                }
                <a class="btn" [routerLink]="['/missions', m.id]">{{
                  m.author === me() ? 'Open' : 'Repair'
                }}</a>
              </div>
            </li>
          } @empty {
            <li>Nobody has made a mission yet. Be the first.</li>
          }
        </ul>
      } @else if (!error()) {
        <p class="note">Loading…</p>
      }
    </main>
  `,
})
export class MissionsComponent {
  private readonly api = inject(GameApiService);
  private readonly auth = inject(AuthService);

  protected readonly missions = signal<DebugMissionSummary[] | null>(null);
  protected readonly solved = signal(new Set<string>());
  protected readonly error = signal('');
  private readonly user = computed(() => (this.auth.loggedIn() ? this.auth.user() : null));
  protected readonly me = computed(() => this.user()?.username ?? null);
  protected readonly developer = computed(() => !!this.user()?.isDeveloper);

  constructor() {
    void this.load();
  }

  protected async remove(m: DebugMissionSummary) {
    if (!confirm(`Delete "${m.title}"? Players can no longer solve it.`)) return;
    this.error.set('');
    try {
      await this.api.deleteMission(m.id);
      this.missions.update((l) => l?.filter((x) => x.id !== m.id) ?? null);
    } catch (err) {
      this.error.set(messageOf(err));
    }
  }

  private async load() {
    try {
      const [missions, solved] = await Promise.all([
        this.api.debugMissions(),
        this.auth.loggedIn() ? this.api.solvedDebugMissions() : [],
      ]);
      this.solved.set(new Set(solved));
      this.missions.set(missions);
    } catch (err) {
      this.error.set(messageOf(err));
    }
  }
}
