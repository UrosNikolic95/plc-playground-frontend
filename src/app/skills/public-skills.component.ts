import { Component, effect, inject, input, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { SkillPage } from '../core/api.types';
import { messageOf } from '../core/errors';
import { GameApiService } from '../core/game-api.service';
import { SkillSheetComponent } from './skill-sheet.component';

/** The page a player shares, open to anyone: /skills/<username>. */
@Component({
  selector: 'app-public-skills',
  imports: [RouterLink, SkillSheetComponent],
  template: `
    <main class="rank skills">
      @if (page(); as p) {
        <app-skill-sheet [page]="p" />
      } @else if (error()) {
        <h1>Skills</h1>
        <p class="err" role="alert">{{ error() }}</p>
      } @else {
        <p class="note">Loading…</p>
      }
      <p><a class="btn" routerLink="/">Open PLC playground</a></p>
    </main>
  `,
})
export class PublicSkillsComponent {
  private readonly api = inject(GameApiService);
  private readonly title = inject(Title);

  /** From the address, bound by the router. */
  readonly username = input.required<string>();

  protected readonly page = signal<SkillPage | null>(null);
  protected readonly error = signal('');

  constructor() {
    effect(() => void this.load(this.username()));
  }

  private async load(username: string) {
    this.page.set(null);
    this.error.set('');
    try {
      const p = await this.api.skillsOf(username);
      if (username !== this.username()) return;
      this.page.set(p);
      this.title.setTitle(`${p.firstName} ${p.lastName} · PLC playground`);
    } catch (err) {
      if (username === this.username()) this.error.set(messageOf(err));
    }
  }
}
