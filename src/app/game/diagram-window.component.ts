import { AfterViewInit, Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { SaveData } from '../core/api.types';
import { wiringDiagram } from './engine/wiring-diagram';

const STEP = 1.25;

/** The wiring diagram of a build, in a window over the page. */
@Component({
  selector: 'app-diagram-window',
  // Keys pressed here must not reach the game's shortcuts: Delete would remove a part.
  template: `
    <dialog
      #dialog
      class="vw dg"
      aria-labelledby="dg-title"
      (close)="closed.emit()"
      (keydown)="$event.stopPropagation()"
      (pointerdown)="$event.target === dialog && dialog.close()"
    >
      <div class="vw-in">
        <div class="vw-top">
          <h2 id="dg-title">Wiring diagram</h2>
          <div class="dg-act">
            @if (drawing()) {
              <button class="btn" type="button" aria-label="Zoom out" (click)="zoom(1 / step)">−</button>
              <button class="btn" type="button" (click)="fit()">Fit width</button>
              <button class="btn" type="button" aria-label="Zoom in" (click)="zoom(step)">+</button>
            }
            <button class="btn" type="button" autofocus (click)="dialog.close()">Close</button>
          </div>
        </div>
        <div class="dg-body" #body tabindex="0" role="region" aria-label="Diagram">
          @if (drawing(); as d) {
            <img
              [src]="d.src"
              [style.width.px]="d.width * scale()"
              alt="Wiring diagram: every part as a circuit symbol, joined by numbered wires"
            />
          } @else {
            <p>There is nothing to draw yet. Place some parts first.</p>
          }
        </div>
      </div>
    </dialog>
  `,
})
export class DiagramWindowComponent implements AfterViewInit {
  readonly data = input.required<SaveData>();
  readonly closed = output<void>();

  protected readonly step = STEP;
  protected readonly scale = signal(1);
  /** As an image address: an <img> cannot run anything inside it. */
  protected readonly drawing = computed(() => {
    const d = wiringDiagram(this.data());
    return d && { width: d.width, src: 'data:image/svg+xml,' + encodeURIComponent(d.svg) };
  });

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');

  ngAfterViewInit() {
    this.dialog().nativeElement.showModal();
    // Small print stays readable: a wide diagram starts scrollable instead of tiny.
    this.fit(0.75);
  }

  protected fit(least = 0.1) {
    const d = this.drawing();
    if (d) this.scale.set(Math.max(least, Math.min(1.5, (this.body().nativeElement.clientWidth - 24) / d.width)));
  }

  protected zoom(by: number) {
    this.scale.update((s) => Math.min(4, Math.max(0.2, s * by)));
  }
}
