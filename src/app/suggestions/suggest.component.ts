import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OwnSuggestion } from '../core/api.types';
import { AuthService } from '../core/auth.service';
import { messageOf } from '../core/errors';
import { GameApiService } from '../core/game-api.service';
import { statusLabel, SUGGESTION_MAX, SUGGESTION_MIN, when } from './status';

/** Players send the developer a suggestion and see what became of earlier ones. */
@Component({
  selector: 'app-suggest',
  imports: [RouterLink],
  template: `
    <main class="rank sugg">
      <div class="rank-top">
        <h1>Suggest an idea</h1>
        <a class="btn" routerLink="/">Back to the cabinet</a>
      </div>
      @if (!auth.loggedIn()) {
        <p class="note">
          Missing a part, a mission idea, found a bug? <a routerLink="/login">Log in</a> to send the
          developer a suggestion.
        </p>
      } @else {
        <form class="sugg-form" (submit)="send($event)">
          <label for="sugg-text"
            >Missing a part, a mission idea, found a bug? Tell the developer.</label
          >
          <textarea
            id="sugg-text"
            name="text"
            required
            [attr.minlength]="min"
            [attr.maxlength]="max"
            [value]="text()"
            (input)="onInput($event)"
            placeholder="What would make the game better?"
          ></textarea>
          <div class="sugg-row">
            <small [class.over]="text().length > max">{{ text().length }} / {{ max }}</small>
            <button class="btn pri" type="submit" [disabled]="busy() || !valid()">
              Send suggestion
            </button>
          </div>
          @if (error()) {
            <p class="err" role="alert">{{ error() }}</p>
          }
          @if (sent()) {
            <p class="ok" role="status">Thank you! The developer will read it.</p>
          }
        </form>

        <h2>Your suggestions</h2>
        @if (mine() === null) {
          <p class="note">Loading…</p>
        } @else if (!mine()!.length) {
          <p class="note">You have not sent any yet.</p>
        } @else {
          <ul class="sugg-list">
            @for (s of mine(); track s.id) {
              <li>
                <div class="sugg-meta">
                  <span>{{ when(s.createdAt) }}</span>
                  <span class="badge" [attr.data-status]="s.status">{{
                    statusLabel(s.status)
                  }}</span>
                </div>
                <p class="sugg-text">{{ s.text }}</p>
              </li>
            }
          </ul>
        }
      }
    </main>
  `,
})
export class SuggestComponent {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(GameApiService);

  protected readonly min = SUGGESTION_MIN;
  protected readonly max = SUGGESTION_MAX;
  protected readonly when = when;
  protected readonly statusLabel = statusLabel;

  protected readonly text = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly sent = signal(false);
  protected readonly mine = signal<OwnSuggestion[] | null>(null);
  protected readonly valid = computed(() => {
    const n = this.text().trim().length;
    return n >= SUGGESTION_MIN && n <= SUGGESTION_MAX;
  });

  constructor() {
    if (this.auth.loggedIn()) void this.load();
  }

  protected onInput(e: Event) {
    this.text.set((e.target as HTMLTextAreaElement).value);
    this.sent.set(false);
  }

  protected async send(e: Event) {
    e.preventDefault();
    if (!this.valid() || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const s = await this.api.suggest(this.text().trim());
      this.mine.update((list) => [s, ...(list ?? [])]);
      this.text.set('');
      this.sent.set(true);
    } catch (err) {
      this.error.set(messageOf(err));
    } finally {
      this.busy.set(false);
    }
  }

  private async load() {
    try {
      this.mine.set(await this.api.mySuggestions());
    } catch (err) {
      this.mine.set([]);
      this.error.set(messageOf(err));
    }
  }
}
