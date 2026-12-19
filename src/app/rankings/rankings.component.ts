import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { RankingKind, RankingRow } from '../core/api.types';
import { AuthService } from '../core/auth.service';
import { messageOf } from '../core/errors';
import { GameApiService } from '../core/game-api.service';

const KINDS: { id: RankingKind; tab: string; heading: string; unit: string; empty: string }[] = [
  {
    id: 'passed',
    tab: 'Passed missions',
    heading: 'Most missions passed',
    unit: 'Missions passed',
    empty: 'Nobody has passed a mission yet.',
  },
  {
    id: 'workspaces',
    tab: 'Workspaces',
    heading: 'Most free-build workspaces',
    unit: 'Workspaces',
    empty: 'Nobody has a free-build workspace yet.',
  },
  {
    id: 'clean',
    tab: 'Passing workspaces',
    heading: 'Most workspaces passing every check',
    unit: 'Passing workspaces',
    empty: 'No workspace passes every check yet.',
  },
];

/** Public leaderboards; the ranking shown is kept in the URL as ?by=. */
@Component({
  selector: 'app-rankings',
  imports: [RouterLink],
  template: `
    <main class="rank">
      <div class="rank-top">
        <h1>Rankings</h1>
        <a class="btn" routerLink="/">Back to the cabinet</a>
      </div>
      <div class="seg" role="group" aria-label="Ranking">
        @for (k of kinds; track k.id) {
          <button type="button" [attr.aria-pressed]="k.id === kind().id" (click)="choose(k.id)">{{ k.tab }}</button>
        }
      </div>
      <h2>{{ kind().heading }}</h2>
      @if (error()) {
        <p class="err" role="alert">{{ error() }}</p>
      } @else if (rows() === null) {
        <p class="note">Loading…</p>
      } @else if (!rows()!.length) {
        <p class="note">{{ kind().empty }}</p>
      } @else {
        <table>
          <thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">{{ kind().unit }}</th></tr></thead>
          <tbody>
            @for (r of rows(); track r.username) {
              <tr [class.me]="r.username === me()">
                <td>{{ r.rank }}</td>
                <td>{{ r.username }}@if (r.username === me()) { <span class="you">you</span> }</td>
                <td>{{ r.value }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    </main>
  `,
})
export class RankingsComponent {
  private readonly api = inject(GameApiService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  /** The `by` query parameter, bound by the router. */
  readonly by = input<string>();

  protected readonly kinds = KINDS;
  protected readonly kind = computed(() => KINDS.find((k) => k.id === this.by()) ?? KINDS[0]);
  protected readonly me = computed(() => (this.auth.loggedIn() ? this.auth.user()?.username : null));
  protected readonly rows = signal<RankingRow[] | null>(null);
  protected readonly error = signal('');

  private request = 0;

  constructor() {
    effect(() => void this.load(this.kind().id));
  }

  protected choose(by: RankingKind) {
    void this.router.navigate([], { queryParams: { by }, replaceUrl: true });
  }

  private async load(by: RankingKind) {
    const n = ++this.request;
    this.rows.set(null);
    this.error.set('');
    try {
      const r = await this.api.rankings(by);
      if (n === this.request) this.rows.set(r.rows);
    } catch (err) {
      if (n === this.request) this.error.set(messageOf(err));
    }
  }
}
