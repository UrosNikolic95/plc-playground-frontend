import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SiteStats } from '../core/api.types';
import { messageOf } from '../core/errors';
import { GameApiService } from '../core/game-api.service';
import { when } from '../suggestions/status';

/** The developer's view of how much the site is used. */
@Component({
  selector: 'app-stats',
  imports: [RouterLink],
  template: `
    <main class="rank stats">
      <div class="rank-top">
        <h1>Site statistics</h1>
        <a class="btn" routerLink="/">Back to the cabinet</a>
      </div>
      @if (error()) {
        <p class="err" role="alert">{{ error() }}</p>
      } @else if (!stats()) {
        <p class="note">Loading…</p>
      } @else {
        @for (t of tables(); track t.heading) {
          <h2>{{ t.heading }}</h2>
          <table>
            <tbody>
              @for (r of t.rows; track r.label) {
                <tr>
                  <th scope="row">{{ r.label }}</th>
                  <td>{{ r.value.toLocaleString('en') }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
        @if (stats()!.countingSince; as since) {
          <p class="note">Visits and API calls counted since {{ when(since) }}.</p>
        }
      }
    </main>
  `,
})
export class StatsComponent {
  private readonly api = inject(GameApiService);

  protected readonly when = when;
  protected readonly stats = signal<SiteStats | null>(null);
  protected readonly error = signal('');

  protected readonly tables = computed(() => {
    const s = this.stats();
    if (!s) return [];
    return [
      {
        heading: 'Users',
        rows: [
          { label: 'Registered', value: s.registeredUsers },
          { label: 'Active in the last 7 days', value: s.active7Days },
          { label: 'Active in the last 30 days', value: s.active30Days },
          { label: 'Active in the last year', value: s.activeYear },
        ],
      },
      {
        heading: 'Traffic',
        rows: [
          { label: 'Visits', value: s.visits },
          { label: 'API calls', value: s.apiCalls },
        ],
      },
    ];
  });

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      this.stats.set(await this.api.siteStats());
    } catch (err) {
      const forbidden = err instanceof HttpErrorResponse && err.status === 403;
      this.error.set(forbidden ? 'Only the developer can see the statistics.' : messageOf(err));
    }
  }
}
