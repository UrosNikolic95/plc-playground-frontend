import { AfterViewInit, Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { SaveData } from '../core/api.types';
import { wiringDiagram } from './engine/wiring-diagram';

const MIN_SCALE = 0.1;
const MAX_SCALE = 4;
/** Space around a fitted diagram. */
const MARGIN = 12;
/** How much of the diagram stays in view however far it is dragged. */
const KEEP = 60;
/** How far an arrow key moves the diagram. */
const ARROW = 60;
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [ARROW, 0],
  ArrowRight: [-ARROW, 0],
  ArrowUp: [0, ARROW],
  ArrowDown: [0, -ARROW],
};

interface Point {
  x: number;
  y: number;
}

/**
 * The wiring diagram of a build, in a window over the page. The wheel zooms at
 * the pointer and dragging pans; two fingers do both. With the keyboard, the
 * arrows pan and + and − zoom.
 */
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
              <span class="dg-hint">Scroll to zoom, drag to move</span>
              <button class="btn" type="button" (click)="fit()">Fit width</button>
            }
            <button class="btn" type="button" autofocus (click)="dialog.close()">Close</button>
          </div>
        </div>
        <div
          class="dg-body"
          #body
          tabindex="0"
          role="region"
          aria-label="Diagram. Arrow keys move it, plus and minus zoom."
          [class.dragging]="dragging()"
          (wheel)="wheel($event)"
          (pointerdown)="down($event)"
          (pointermove)="move($event)"
          (pointerup)="up($event)"
          (pointercancel)="up($event)"
          (lostpointercapture)="up($event)"
          (keydown)="key($event)"
        >
          @if (drawing(); as d) {
            <img
              [src]="d.src"
              [style.width.px]="d.width * view().scale"
              [style.transform]="'translate(' + view().x + 'px,' + view().y + 'px)'"
              draggable="false"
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

  /** Where the diagram's top left corner is in the window, and its size. */
  protected readonly view = signal({ x: MARGIN, y: MARGIN, scale: 1 });
  protected readonly dragging = signal(false);
  /** As an image address: an <img> cannot run anything inside it. */
  protected readonly drawing = computed(() => {
    const d = wiringDiagram(this.data());
    return d && { width: d.width, height: d.height, src: 'data:image/svg+xml,' + encodeURIComponent(d.svg) };
  });

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');
  /** The mouse button or fingers now down, by pointer id. */
  private readonly pointers = new Map<number, Point>();

  ngAfterViewInit() {
    this.dialog().nativeElement.showModal();
    // Small print stays readable: a wide diagram starts partly out of view instead of tiny.
    this.fit(0.75);
  }

  protected fit(least = MIN_SCALE) {
    const d = this.drawing();
    if (!d) return;
    const room = this.body().nativeElement.clientWidth;
    const scale = Math.max(least, Math.min(1.5, (room - 2 * MARGIN) / d.width));
    this.view.set({ x: Math.max(MARGIN, (room - d.width * scale) / 2), y: MARGIN, scale });
  }

  protected wheel(e: WheelEvent) {
    e.preventDefault();
    // Some browsers report lines or pages instead of pixels.
    const pixels = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    // A touchpad pinch arrives as small steps with Ctrl set.
    const speed = e.ctrlKey && Math.abs(pixels) < 50 ? 0.01 : 0.002;
    this.zoom(Math.exp(-Math.max(-300, Math.min(300, pixels)) * speed), this.at(e));
  }

  protected down(e: PointerEvent) {
    if (e.button > 1 || !this.drawing()) return;
    // The middle button would otherwise start the browser's own scrolling.
    if (e.button === 1) e.preventDefault();
    this.body().nativeElement.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, this.at(e));
    this.dragging.set(true);
  }

  protected move(e: PointerEvent) {
    if (!this.pointers.has(e.pointerId)) return;
    const before = this.grip();
    this.pointers.set(e.pointerId, this.at(e));
    const after = this.grip();
    this.pan(after.x - before.x, after.y - before.y);
    if (before.spread && after.spread) this.zoom(after.spread / before.spread, after);
  }

  protected up(e: PointerEvent) {
    this.pointers.delete(e.pointerId);
    this.dragging.set(this.pointers.size > 0);
  }

  protected key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const arrow = ARROWS[e.key];
    if (arrow) this.pan(...arrow);
    else if (e.key === '+' || e.key === '=') this.zoom(1.25);
    else if (e.key === '-') this.zoom(1 / 1.25);
    else return;
    e.preventDefault();
  }

  private pan(dx: number, dy: number) {
    this.view.update((v) => this.kept({ ...v, x: v.x + dx, y: v.y + dy }));
  }

  /** Zooms so that the point of the diagram at `at` (the middle by default) stays there. */
  private zoom(by: number, at?: Point) {
    const { clientWidth, clientHeight } = this.body().nativeElement;
    const { x, y } = at ?? { x: clientWidth / 2, y: clientHeight / 2 };
    this.view.update((v) => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * by));
      const k = scale / v.scale;
      return this.kept({ x: x - (x - v.x) * k, y: y - (y - v.y) * k, scale });
    });
  }

  /** The view, moved if needed so that the diagram cannot be lost outside the window. */
  private kept(v: { x: number; y: number; scale: number }) {
    const d = this.drawing();
    if (!d) return v;
    const { clientWidth, clientHeight } = this.body().nativeElement;
    return {
      x: Math.min(clientWidth - KEEP, Math.max(KEEP - d.width * v.scale, v.x)),
      y: Math.min(clientHeight - KEEP, Math.max(KEEP - d.height * v.scale, v.y)),
      scale: v.scale,
    };
  }

  /** The middle of the pointers that are down and, for two, how far apart they are. */
  private grip() {
    const [a, b] = [...this.pointers.values()];
    if (!b) return { ...a, spread: 0 };
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) };
  }

  /** Where in the window a mouse event is. */
  private at(e: MouseEvent): Point {
    const r = this.body().nativeElement.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
}
