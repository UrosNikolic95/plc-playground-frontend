import { Component, computed, input, signal } from '@angular/core';
import { ShownWorkspace, SkillPage } from '../core/api.types';
import { cabinetImage } from '../game/engine/cabinet-svg';
import { WorkspaceWindowComponent } from './workspace-window.component';

/** A player's skills page as visitors see it. */
@Component({
  selector: 'app-skill-sheet',
  imports: [WorkspaceWindowComponent],
  template: `
    <section class="sheet">
      <h1>{{ name() }}</h1>
      <p class="user">{{ page().username }} on PLC playground</p>

      <dl class="sk-stats">
        <div>
          <dt>Missions solved</dt>
          <dd>
            {{ page().missions.length }} <small>of {{ page().missionTotal }}</small>
          </dd>
        </div>
        <div>
          <dt>Workspaces passing every check</dt>
          <dd>{{ page().passingWorkspaces }}</dd>
        </div>
      </dl>

      <h2>Solved missions</h2>
      @if (page().missions.length) {
        <table class="sk-missions">
          <thead>
            <tr>
              <th scope="col">Mission</th>
              <th scope="col">Stars</th>
            </tr>
          </thead>
          <tbody>
            @for (m of page().missions; track m.id) {
              <tr>
                <td>{{ m.name }}</td>
                <td>
                  <span class="sk-stars" role="img" [attr.aria-label]="m.stars + ' of 3 stars'">{{
                    stars(m.stars)
                  }}</span>
                </td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <p class="note">No missions solved yet.</p>
      }

      @if (builds().length) {
        <h2>Workspaces</h2>
        <div class="sk-builds">
          @for (b of builds(); track b.id) {
            <article>
              <button
                type="button"
                class="sk-open"
                [attr.aria-label]="'Open ' + b.name + ' and operate it'"
                (click)="open.set(b)"
              >
                <img [src]="b.image" alt="" />
                <span class="btn pri">Open and operate</span>
              </button>
              <div class="txt">
                <h3>{{ b.name }}</h3>
                @if (b.passesChecks) {
                  <div><span class="badge pass">Passes every check</span></div>
                }
                <p>
                  {{ b.data.items.length }} pieces · {{ b.data.wires.length }} wires
                </p>
                @if (b.data.prog.trim()) {
                  <details>
                    <summary>PLC program</summary>
                    <pre>{{ b.data.prog }}</pre>
                  </details>
                }
              </div>
            </article>
          }
        </div>
      }
    </section>
    @if (open(); as w) {
      <app-workspace-window [workspace]="w" (closed)="open.set(null)" />
    }
  `,
})
export class SkillSheetComponent {
  readonly page = input.required<SkillPage>();

  protected readonly name = computed(
    () => `${this.page().firstName} ${this.page().lastName}`.trim() || this.page().username,
  );
  protected readonly builds = computed(() =>
    this.page().workspaces.map((w) => ({ ...w, image: cabinetImage(w.data) })),
  );

  /** The workspace open in the operating window. */
  protected readonly open = signal<ShownWorkspace | null>(null);

  protected stars(n: number) {
    return '★'.repeat(n) + '☆'.repeat(3 - n);
  }
}
