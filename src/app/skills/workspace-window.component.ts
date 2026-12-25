import {
  AfterViewInit,
  Component,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  viewChild,
} from '@angular/core';
import { Catalog, ShownWorkspace } from '../core/api.types';
import { GameApiService } from '../core/game-api.service';
import { createEngine } from '../game/engine/engine';
import { EngineHandle } from '../game/engine/types';
import { PartDefsComponent } from '../game/part-defs.component';

const FREE = 'free';

/**
 * A finished workspace running in a window over the page. Visitors press its
 * buttons and watch it work; there is nothing to edit it with, and nothing
 * they do is kept.
 */
@Component({
  selector: 'app-workspace-window',
  imports: [PartDefsComponent],
  template: `
    <dialog
      #dialog
      class="vw"
      aria-labelledby="vw-name"
      (close)="closed.emit()"
      (pointerdown)="$event.target === dialog && dialog.close()"
    >
      <div class="vw-in">
        <div class="vw-top">
          <h2 id="vw-name">{{ workspace().name }}</h2>
          <button class="btn" type="button" (click)="dialog.close()">Close</button>
        </div>
        <app-part-defs />
        <div class="vw-body">
          <div class="vw-main">
            <div id="status"></div>
            <div id="stage">
              <div id="world">
                <div id="mz">
                  <b>Machine diagram</b><span>Field devices: buttons, sensors, tanks, motors</span>
                </div>
                <div id="frame">
                  <div class="tag"><span>+CP1 control cabinet · 400 V 3~ / 24 V DC</span></div>
                </div>
                <div id="plate"></div>
                <svg id="wl" viewBox="0 0 1040 1220"><g id="wg"></g><line id="rub" /></svg>
                <div id="ghost" class="it"></div>
              </div>
              <div id="alarm" role="alert"></div>
            </div>
          </div>
          <div class="vw-side">
            <div class="card">
              <h2>PLC</h2>
              <div class="prow">
                <button class="btn" id="runbtn" type="button">Switch to STOP</button>
                <span id="plcst"></span>
              </div>
              @if (workspace().data.prog.trim()) {
                <details>
                  <summary>PLC program</summary>
                  <pre>{{ workspace().data.prog }}</pre>
                </details>
              }
            </div>
            <div class="card" id="info"><div id="infoTop"></div></div>
            <div class="card">
              <h2>I/O list</h2>
              <div id="iol"></div>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  `,
})
export class WorkspaceWindowComponent implements AfterViewInit, OnDestroy {
  readonly workspace = input.required<ShownWorkspace>();
  readonly closed = output<void>();

  private readonly api = inject(GameApiService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private engine: EngineHandle | null = null;
  private destroyed = false;

  async ngAfterViewInit() {
    const root = this.dialog().nativeElement;
    root.showModal();
    // The catalog only refreshes names and help text; the built-in ones do without it.
    const catalog = await this.api.catalog().catch((): Catalog => ({ parts: [], missions: [] }));
    if (this.destroyed) return;
    const nothing = () => undefined;
    this.engine = createEngine(root, {
      view: true,
      catalog,
      initial: { mid: FREE, saves: { [FREE]: this.workspace().data } },
      progress: {},
      save: nothing,
      reset: nothing,
      missionChanged: nothing,
      passed: nothing,
    });
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.engine?.destroy();
  }
}
