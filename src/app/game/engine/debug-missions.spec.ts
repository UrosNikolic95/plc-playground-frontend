import { TestBed } from '@angular/core/testing';
import type { SaveData } from '../../core/api.types';
import { WorkbenchComponent } from '../workbench.component';
import { createEngine } from './engine';
import type { EngineHandle } from './types';

/** Makes and repairs debugging missions on the real engine and markup, starting from the finished examples. */

let root: HTMLElement;
let engine: EngineHandle | undefined;
let ready: boolean;
let passed: number;

function open(kind: 'game' | 'make' | 'repair', source?: SaveData, data = source, mid = 'debug') {
  engine?.destroy();
  TestBed.resetTestingModule();
  const f = TestBed.createComponent(WorkbenchComponent);
  f.componentRef.setInput('kind', kind);
  f.detectChanges();
  root = f.nativeElement as HTMLElement;
  if (kind === 'game') root.insertAdjacentHTML('beforeend', '<select id="mission"></select>');
  ready = false;
  passed = 0;
  engine = createEngine(root, {
    catalog: { parts: [], missions: [] },
    debug: source && { make: kind === 'make', brief: 'It fails.', source, data: data! },
    initial: { mid, saves: {} },
    progress: {},
    save: () => undefined,
    reset: () => undefined,
    missionChanged: () => undefined,
    passed: () => passed++,
    verdict: (_, ok) => (ready = ok),
  });
  return engine.snapshot().data;
}
const example = (id: string) => open('game', undefined, undefined, id);
const failing = () => [...root.querySelectorAll('#checks li:not(.ok)')].map((li) => li.textContent ?? '');
const press = (el: Element) => el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
const button = (id: string) => root.querySelector<HTMLButtonElement>('#' + id)!;
const pickWire = (d: SaveData, a: string, b: string) => {
  const w = d.wires.find((w) => w.a === a && w.b === b)!;
  press(root.querySelector(`.w[data-w="${w.id}"]`)!);
};
const pickPart = (id: number) => press(root.querySelector(`[data-id="${id}"]`)!);

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(() => {
  engine?.destroy();
  engine = undefined;
});

describe('Making a debugging mission', () => {
  it('needs a fault, and only offers faults', () => {
    const src = example('ex1');
    open('make', src);
    expect(ready).toBe(false);
    expect(failing().length).toBe(2);
    expect(root.querySelector('#bar, #m-build, #clear, #dl')).toBeNull();
    expect(root.querySelector<HTMLTextAreaElement>('#prog')!.readOnly).toBe(true);
    // A part cannot be deleted.
    pickPart(17);
    button('del').click();
    expect(engine!.snapshot().data.items.length).toBe(src.items.length);
  });

  it('burns a wire, breaks a part and undoes both', () => {
    const src = example('ex1');
    open('make', src);
    pickWire(src, '13.14', '7.c0');
    button('fault').click();
    expect(ready).toBe(true);
    pickPart(16);
    button('fault').click();
    const made = engine!.snapshot().data;
    expect(made.wires.filter((w) => w.burnt).length).toBe(1);
    expect(made.items.filter((i) => i.broken).map((i) => i.id)).toEqual([16]);
    expect(root.querySelector('#verdict')!.textContent).toContain('1 broken part, 1 burnt wire');
    button('undo').click();
    button('undo').click();
    expect(ready).toBe(false);
  });

  it('accepts a removed wire', () => {
    const src = example('ex1');
    open('make', src);
    pickWire(src, '23.c', '17.PE');
    button('del').click();
    expect(ready).toBe(true);
    expect(root.querySelector('#verdict')!.textContent).toContain('1 wiring change');
  });
});

describe('Faults', () => {
  const broke = (d: SaveData, ...ids: number[]): SaveData => ({
    ...d,
    items: d.items.map((i) => (ids.includes(i.id) ? { ...i, broken: true } : i)),
  });

  it('every breakable part and every wire of an example matters, and the original passes', () => {
    // Conveyor: 3 feed, 9/10/12 rails and ducts and the like cannot be broken.
    const src = example('ex1');
    open('repair', src);
    expect(failing()).toEqual([]);
    expect(passed).toBe(1);
    for (const id of [4, 5, 6, 7, 8, 11, 13, 14, 15, 16, 17]) {
      open('repair', src, broke(src, id));
      expect(failing().length, `part ${id}`).toBeGreaterThan(0);
      open('make', src, src);
      pickPart(id);
      button('fault').click();
      expect(ready, `part ${id}`).toBe(true);
    }
  });

  it('are repaired by replacing the part and the wire', () => {
    const src = example('ex1');
    const bad = broke(src, 14);
    bad.wires = src.wires.map((w) => (w.a === '8.c0' ? { ...w, burnt: true } : w));
    open('repair', src, bad);
    expect(root.querySelector('.burnt, .it.broken')).toBeNull(); // not given away
    button('m-wire').click();
    pickPart(13);
    button('fault').click();
    expect(root.querySelector('#status')!.textContent).toContain('was fine');
    pickPart(14);
    button('fault').click();
    expect(root.querySelector('#status')!.textContent).toContain('was broken');
    expect(passed).toBe(0);
    pickWire(src, '8.c0', '11.A1');
    button('fault').click();
    expect(failing()).toEqual([]);
    expect(passed).toBe(1);
  });

  it('notices swapped buttons and motor phases, which leave no connection error', () => {
    const src = example('ex1');
    const swap = (d: SaveData, p: string, q: string): SaveData => ({
      ...d,
      wires: d.wires.map((w) => ({ ...w, b: w.b === p ? q : w.b === q ? p : w.b })),
    });
    for (const [p, q] of [['7.c0', '7.c1'], ['17.V', '17.W']]) {
      open('repair', src, swap(src, p, q));
      expect(failing()).toEqual(['The machine does everything the original did']);
    }
  });

  it('accepts another way of wiring that does the same', () => {
    const src = example('ex1');
    const moved = {
      ...src,
      wires: src.wires.map((w) => (w.b === '7.c1' ? { ...w, b: '7.c5' } : w)),
    };
    open('repair', src, moved);
    expect(failing().length).toBe(1);
    open('repair', src, { ...moved, prog: src.prog.replace('AND I0.1', 'AND I0.5') });
    expect(failing()).toEqual([]);
  });

  it.each(['ex2', 'ex3', 'ex4'])('are found in %s, and its original passes in reasonable time', (ex) => {
    const src = example(ex);
    const t = performance.now();
    open('repair', src);
    expect(failing()).toEqual([]);
    expect(performance.now() - t).toBeLessThan(5000);
    for (const i of src.items.filter((i) => ['lvl', 'sel', 'limit', 'pbs', 'valve', 'pump', 'motor', 'lampR'].includes(i.t))) {
      open('make', src);
      pickPart(i.id);
      button('fault').click();
      expect(ready, `${i.t} ${i.id}`).toBe(true);
    }
  }, 30_000);
});
