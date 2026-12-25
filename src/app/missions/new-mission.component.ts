import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { val } from '../auth/field';
import { MissionSource } from '../core/api.types';
import { messageOf } from '../core/errors';
import { GameApiService } from '../core/game-api.service';

/** First step of making a debugging mission: which working machine to break a copy of. */
@Component({
  selector: 'app-new-mission',
  imports: [RouterLink],
  template: `
    <main class="rank">
      <div class="rank-top">
        <h1>Make a mission</h1>
        <a class="btn" routerLink="/missions">Back to missions</a>
      </div>
      <p class="note">
        Choose a working machine, your own or another player's. You break a copy of it; the
        workspace itself stays as it is.
      </p>
      @if (error()) {
        <p class="err" role="alert">{{ error() }}</p>
      } @else if (sources()) {
        <input
          class="dm-find"
          type="search"
          aria-label="Find a workspace or player"
          placeholder="Find a workspace or player"
          [value]="find()"
          (input)="find.set(val($event))"
        />
        <ul class="dm-list">
          @for (s of shown(); track s.id) {
            <li>
              <div>
                <h2>{{ s.name }}</h2>
                <small
                  >{{ s.mine ? 'yours' : 'by ' + s.username }} · {{ s.parts }} pieces ·
                  {{ s.wires }} wires</small
                >
              </div>
              <a class="btn" [routerLink]="['/missions/new', s.id]">Break a copy</a>
            </li>
          } @empty {
            <li>
              {{
                find()
                  ? 'No working workspace matches.'
                  : 'No workspace passes every check yet. Build one in Free build first.'
              }}
            </li>
          }
        </ul>
      } @else {
        <p class="note">Loading…</p>
      }
    </main>
  `,
})
export class NewMissionComponent {
  private readonly api = inject(GameApiService);
  protected readonly val = val;
  protected readonly sources = signal<MissionSource[] | null>(null);
  protected readonly error = signal('');
  protected readonly find = signal('');
  protected readonly shown = computed(() => {
    const f = this.find().trim().toLowerCase();
    return (this.sources() ?? []).filter((s) =>
      `${s.name} ${s.username}`.toLowerCase().includes(f),
    );
  });

  constructor() {
    this.api.missionSources().then(
      (l) => this.sources.set(l),
      (err) => this.error.set(messageOf(err)),
    );
  }
}
