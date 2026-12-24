import { Component, computed, input } from '@angular/core';
import { SkillPage } from '../core/api.types';
import { cabinetImage } from '../game/engine/cabinet-svg';

/** A player's skills page as visitors see it. */
@Component({
  selector: 'app-skill-sheet',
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
              <th scope="col">Cost</th>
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
                <td>€{{ m.cost }}</td>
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
              <img [src]="b.image" [alt]="'Cabinet and machine diagram of ' + b.name" />
              <div class="txt">
                <h3>{{ b.name }}</h3>
                @if (b.passesChecks) {
                  <div><span class="badge pass">Passes every check</span></div>
                }
                <p>
                  {{ b.data.items.length }} parts · {{ b.data.wires.length }} wires · €{{ b.cost }}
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

  protected stars(n: number) {
    return '★'.repeat(n) + '☆'.repeat(3 - n);
  }
}
