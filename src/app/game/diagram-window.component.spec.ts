import { TestBed } from '@angular/core/testing';
import type { SaveData } from '../core/api.types';
import { DiagramWindowComponent } from './diagram-window.component';

const data: SaveData = {
  items: [{ id: 1, t: 'pb', x: 100, y: 100 }],
  wires: [],
  prog: '',
  run: false,
};

describe('Wiring diagram window', () => {
  let body: HTMLElement;
  let img: HTMLImageElement;
  let send: (type: string, init: MouseEventInit & { pointerId?: number; deltaY?: number }) => Event;

  /** Size and position of the diagram. */
  const view = () => {
    const [x, y] = img.style.transform.match(/-?[\d.]+(e-?\d+)?/g)!.map(Number);
    return { x, y, width: parseFloat(img.style.width) };
  };

  beforeEach(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLElement.prototype.setPointerCapture ??= () => undefined;
    const size = { configurable: true, get: () => 600 };
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', size);
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', size);
    const f = TestBed.createComponent(DiagramWindowComponent);
    f.componentRef.setInput('data', data);
    f.detectChanges();
    f.detectChanges();
    body = (f.nativeElement as HTMLElement).querySelector('.dg-body')!;
    img = body.querySelector('img')!;
    send = (type, { pointerId = 1, deltaY = 0, ...init }) => {
      const e = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
      Object.assign(e, { pointerId, deltaY, deltaMode: 0 });
      body.dispatchEvent(e);
      f.detectChanges();
      return e;
    };
  });

  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
    Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight');
  });

  it('zooms with the wheel around the pointer', () => {
    const a = view();
    const at = { clientX: a.x + a.width / 4, clientY: a.y + 20 };
    expect(send('wheel', { ...at, deltaY: -100 }).defaultPrevented).toBe(true);
    const b = view();
    expect(b.width).toBeGreaterThan(a.width);
    expect((at.clientX - b.x) / b.width).toBeCloseTo(1 / 4);
    send('wheel', { ...at, deltaY: 100 });
    expect(view().width).toBeCloseTo(a.width);
  });

  it('pans while dragging, and only then', () => {
    const a = view();
    send('pointermove', { clientX: 90, clientY: 90 });
    expect(view()).toEqual(a);
    send('pointerdown', { clientX: 100, clientY: 100 });
    send('pointermove', { clientX: 130, clientY: 85 });
    send('pointerup', { clientX: 130, clientY: 85 });
    send('pointermove', { clientX: 300, clientY: 300 });
    expect(view().x).toBeCloseTo(a.x + 30);
    expect(view().y).toBeCloseTo(a.y - 15);
  });

  it('zooms by pinching', () => {
    const a = view();
    send('pointerdown', { pointerId: 1, clientX: 200, clientY: 100 });
    send('pointerdown', { pointerId: 2, clientX: 300, clientY: 100 });
    send('pointermove', { pointerId: 2, clientX: 350, clientY: 100 });
    expect(view().width).toBeCloseTo(a.width * 1.5);
  });

  it('cannot be dragged out of sight', () => {
    send('pointerdown', { clientX: 0, clientY: 0 });
    send('pointermove', { clientX: 9000, clientY: 9000 });
    expect(view().x).toBe(540);
    expect(view().y).toBe(540);
  });

  it('has no plus and minus buttons', () => {
    const labels = [...body.closest('dialog')!.querySelectorAll('button')].map((b) => b.textContent);
    expect(labels).toEqual(['Fit width', 'Close']);
  });
});
