import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ReviewedSuggestion, SuggestionStatus } from '../core/api.types';
import { messageOf } from '../core/errors';
import { GameApiService } from '../core/game-api.service';
import { STATUSES, statusLabel, when } from './status';

type Filter = 'open' | SuggestionStatus | 'all';

/** The developer's view: every player's suggestions, with status and delete. */
@Component({
  selector: 'app-review-suggestions',
  imports: [RouterLink],
  template: `
    <main class="rank sugg">
      <div class="rank-top">
        <h1>Review suggestions</h1>
        <a class="btn" routerLink="/">Back to the cabinet</a>
      </div>
      @if (forbidden()) {
        <p class="err" role="alert">Only the developer can review suggestions.</p>
      } @else {
        <div class="seg" role="group" aria-label="Show">
          @for (f of filters(); track f.id) {
            <button
              type="button"
              [attr.aria-pressed]="f.id === filter()"
              (click)="filter.set(f.id)"
            >
              {{ f.label }} ({{ f.count }})
            </button>
          }
        </div>
        @if (error()) {
          <p class="err" role="alert">{{ error() }}</p>
        }
        @if (all() === null) {
          <p class="note">Loading…</p>
        } @else if (!shown().length) {
          <p class="note">Nothing here.</p>
        } @else {
          <ul class="sugg-list">
            @for (s of shown(); track s.id) {
              <li>
                <div class="sugg-meta">
                  <b>{{ s.username }}</b>
                  <span>{{ when(s.createdAt) }}</span>
                  <span class="badge" [attr.data-status]="s.status">{{
                    statusLabel(s.status)
                  }}</span>
                </div>
                <p class="sugg-text">{{ s.text }}</p>
                <div class="sugg-actions">
                  <label
                    >Status
                    <select
                      [value]="s.status"
                      [disabled]="busy() === s.id"
                      (change)="setStatus(s, $event)"
                    >
                      @for (st of statuses; track st.id) {
                        <option [value]="st.id" [selected]="st.id === s.status">
                          {{ st.label }}
                        </option>
                      }
                    </select>
                  </label>
                  <button
                    class="btn"
                    type="button"
                    [disabled]="busy() === s.id"
                    (click)="remove(s)"
                  >
                    Delete
                  </button>
                </div>
              </li>
            }
          </ul>
        }
      }
    </main>
  `,
})
export class ReviewSuggestionsComponent {
  private readonly api = inject(GameApiService);

  protected readonly statuses = STATUSES;
  protected readonly when = when;
  protected readonly statusLabel = statusLabel;

  protected readonly all = signal<ReviewedSuggestion[] | null>(null);
  protected readonly filter = signal<Filter>('open');
  protected readonly busy = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly forbidden = signal(false);

  private readonly matches = (f: Filter, s: ReviewedSuggestion) =>
    f === 'all' || (f === 'open' ? s.status === 'new' || s.status === 'planned' : s.status === f);

  protected readonly filters = computed(() => {
    const list = this.all() ?? [];
    const ids: { id: Filter; label: string }[] = [
      { id: 'open', label: 'Open' },
      ...STATUSES,
      { id: 'all', label: 'All' },
    ];
    return ids.map((f) => ({ ...f, count: list.filter((s) => this.matches(f.id, s)).length }));
  });

  protected readonly shown = computed(() =>
    (this.all() ?? []).filter((s) => this.matches(this.filter(), s)),
  );

  constructor() {
    void this.load();
  }

  protected async setStatus(s: ReviewedSuggestion, e: Event) {
    const select = e.target as HTMLSelectElement;
    const ok = await this.run(s.id, async () => {
      const updated = await this.api.setSuggestionStatus(s.id, select.value as SuggestionStatus);
      this.all.update((list) => list?.map((x) => (x.id === s.id ? updated : x)) ?? null);
    });
    // Not saved: show the status the server still has.
    if (!ok) select.value = s.status;
  }

  protected async remove(s: ReviewedSuggestion) {
    if (!confirm(`Delete this suggestion from ${s.username}?`)) return;
    await this.run(s.id, async () => {
      await this.api.deleteSuggestion(s.id);
      this.all.update((list) => list?.filter((x) => x.id !== s.id) ?? null);
    });
  }

  /** Runs one change for a suggestion; false if it failed (the error is shown). */
  private async run(id: string, action: () => Promise<void>) {
    this.busy.set(id);
    this.error.set('');
    try {
      await action();
      return true;
    } catch (err) {
      this.error.set(messageOf(err));
      return false;
    } finally {
      this.busy.set(null);
    }
  }

  private async load() {
    try {
      this.all.set(await this.api.allSuggestions());
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 403) this.forbidden.set(true);
      else this.error.set(messageOf(err));
      this.all.set([]);
    }
  }
}
