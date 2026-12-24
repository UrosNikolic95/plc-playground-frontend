import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { val } from '../auth/field';
import { OwnSkillPage, SkillPage, Workspace } from '../core/api.types';
import { messageOf } from '../core/errors';
import { GameApiService } from '../core/game-api.service';
import { SkillSheetComponent } from './skill-sheet.component';

/** As on the server (skill-profile.dto.ts). */
const NAME_MAX = 60;
const MAX_SHOWN = 6;

/** A player fills in, previews and shares their skills page. */
@Component({
  selector: 'app-my-skills',
  imports: [RouterLink, SkillSheetComponent],
  template: `
    <main class="rank skills">
      <div class="rank-top">
        <h1>My skills</h1>
        <a class="btn" routerLink="/">Back to the cabinet</a>
      </div>
      @if (page(); as p) {
        <form class="sk-form" (submit)="save($event)">
          <div class="sk-names">
            <label
              >First name
              <input
                name="firstName"
                autocomplete="given-name"
                required
                [attr.maxlength]="nameMax"
                [value]="firstName()"
                (input)="edit(firstName, val($event))"
              />
            </label>
            <label
              >Last name
              <input
                name="lastName"
                autocomplete="family-name"
                required
                [attr.maxlength]="nameMax"
                [value]="lastName()"
                (input)="edit(lastName, val($event))"
              />
            </label>
          </div>
          <fieldset>
            <legend>Workspaces to show (up to {{ maxShown }}, in the order you tick them)</legend>
            @for (w of choices(); track w.id) {
              <label class="sk-check">
                <input
                  type="checkbox"
                  [checked]="picked().includes(w.id)"
                  [disabled]="!picked().includes(w.id) && picked().length >= maxShown"
                  (change)="toggle(w.id)"
                />
                <span>{{ w.name }}</span>
                @if (w.passesChecks) {
                  <span class="badge pass">Passes every check</span>
                }
              </label>
            } @empty {
              <small
                >Build something in a free-build workspace first; empty ones cannot be shown.</small
              >
            }
          </fieldset>
          <div>
            <label class="sk-check">
              <input
                type="checkbox"
                name="isPublic"
                [checked]="isPublic()"
                (change)="edit(isPublic, !isPublic())"
              />
              <span>Make my page public</span>
            </label>
            <small
              >Anyone with the link can then see your name, solved missions and the workspaces you
              ticked, including later changes to them. Your email is never shown.</small
            >
          </div>
          @if (error()) {
            <p class="err" role="alert">{{ error() }}</p>
          }
          @if (saved()) {
            <p class="ok" role="status">Saved.</p>
          }
          <button class="btn pri" type="submit" [disabled]="busy() || !valid()">Save</button>
        </form>

        @if (published()) {
          <div class="sk-link">
            <input readonly aria-label="Link to your page" [value]="link()" />
            <button class="btn" type="button" (click)="copy()">
              {{ copied() ? 'Copied' : 'Copy link' }}
            </button>
            <a class="btn" [routerLink]="['/skills', p.username]">Open page</a>
          </div>
        }

        <h2>Preview of your saved page</h2>
        <app-skill-sheet [page]="p" />
      } @else if (error()) {
        <p class="err" role="alert">{{ error() }}</p>
      } @else {
        <p class="note">Loading…</p>
      }
    </main>
  `,
})
export class MySkillsComponent {
  private readonly api = inject(GameApiService);

  protected readonly val = val;
  protected readonly nameMax = NAME_MAX;
  protected readonly maxShown = MAX_SHOWN;

  protected readonly firstName = signal('');
  protected readonly lastName = signal('');
  protected readonly isPublic = signal(false);
  protected readonly picked = signal<string[]>([]);
  /** Workspaces with something built in them. */
  protected readonly choices = signal<Workspace[]>([]);

  /** The page as last saved. */
  protected readonly page = signal<SkillPage | null>(null);
  protected readonly published = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly saved = signal(false);
  protected readonly copied = signal(false);
  protected readonly valid = computed(() => !!this.firstName().trim() && !!this.lastName().trim());
  protected readonly link = computed(() => `${location.origin}/skills/${this.page()?.username}`);

  constructor() {
    void this.load();
  }

  protected edit<T>(field: { set(v: T): void }, value: T) {
    field.set(value);
    this.saved.set(false);
  }

  protected toggle(id: string) {
    const now = this.picked();
    this.edit(this.picked, now.includes(id) ? now.filter((x) => x !== id) : [...now, id]);
  }

  protected async save(e: Event) {
    e.preventDefault();
    if (this.busy() || !this.valid()) return;
    this.busy.set(true);
    this.error.set('');
    this.saved.set(false);
    try {
      this.show(
        await this.api.saveSkills({
          firstName: this.firstName().trim(),
          lastName: this.lastName().trim(),
          isPublic: this.isPublic(),
          workspaceIds: this.picked(),
        }),
      );
      this.saved.set(true);
    } catch (err) {
      this.error.set(messageOf(err));
    } finally {
      this.busy.set(false);
    }
  }

  protected async copy() {
    try {
      await navigator.clipboard.writeText(this.link());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      this.error.set('Could not copy. Select the link and copy it yourself.');
    }
  }

  private async load() {
    try {
      const [own, workspaces] = await Promise.all([this.api.mySkills(), this.api.workspaces()]);
      this.choices.set(workspaces.filter((w) => w.data?.items.length));
      this.show(own);
    } catch (err) {
      this.error.set(messageOf(err));
    }
  }

  private show({ isPublic, page }: OwnSkillPage) {
    this.firstName.set(page.firstName);
    this.lastName.set(page.lastName);
    this.isPublic.set(isPublic);
    this.published.set(isPublic);
    this.picked.set(page.workspaces.map((w) => w.id));
    this.page.set(page);
  }
}
