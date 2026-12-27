import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { SaveData } from '../../core/api.types';
import { GameApiService } from '../../core/game-api.service';
import { GameComponent } from '../game.component';
import { createEngine } from './engine';
import type { EngineHandle } from './types';

/**
 * Drives the real engine on the game's own markup: each mission's start
 * layout must fail its checks, and a reference solution must pass them all.
 */

let root: HTMLElement;
let engine: EngineHandle;
/** Stars of each reported pass, in order. */
let passes: number[];

/** Renders the game page (as a guest whose catalog never arrives) and runs an engine on its markup. */
function open(mid: string) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: GameApiService, useValue: { catalog: () => new Promise(() => undefined) } }],
  });
  const f = TestBed.createComponent(GameComponent);
  f.detectChanges();
  root = f.nativeElement as HTMLElement;
  passes = [];
  engine = createEngine(root, {
    catalog: { parts: [], missions: [] },
    initial: { mid, saves: {} },
    progress: {},
    save: () => undefined,
    reset: () => undefined,
    missionChanged: () => undefined,
    passed: (_, stars) => passes.push(stars),
  });
  return engine.snapshot().data;
}

/** [label, passed] for every check in the side panel. */
function checks(): [string, boolean][] {
  return [...root.querySelectorAll('#checks li')].map((li) => [li.textContent ?? '', li.classList.contains('ok')]);
}

const failing = () => checks().filter(([, ok]) => !ok).map(([l]) => l);

function withWires(data: SaveData, add: [string, string][], drop: [string, string][] = []): SaveData {
  const key = (a: string, b: string) => [a, b].sort().join('|');
  const gone = new Set(drop.map(([a, b]) => key(a, b)));
  const wires = data.wires.filter((w) => !gone.has(key(w.a, w.b)));
  let id = Math.max(0, ...wires.map((w) => w.id));
  return { ...data, wires: [...wires, ...add.map(([a, b]) => ({ id: ++id, a, b, c: 0 }))] };
}

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

afterEach(() => engine?.destroy());

describe('Mission 5: hardwired emergency stop', () => {
  // Parts: 7 DI, 8 DQ, 11 contactor K1, 13 Start, 14 Stop, 15 E-stop, 16 green lamp,
  // 17 conveyor, 18 safety relay K2, 19 spare +24 V block, 20 +24 V block, 21 0 V block,
  // 23 PE block, 24 red lamp.
  const safety: [string, string][] = [
    ['20.c', '13.13'], ['13.14', '7.c0'],
    ['20.d', '14.11'], ['14.12', '7.c1'],
    ['20.e', '15.11'], ['15.12', '19.a'], ['19.b', '7.c2'],
    ['19.c', '18.A1'], ['18.A2', '21.c'],
    ['8.c0', '18.11'], ['18.14', '11.A1'], ['11.A2', '21.d'],
    ['8.c1', '16.X1'], ['16.X2', '21.e'],
    ['8.c2', '24.X1'], ['24.X2', '21.f'],
    ['23.c', '17.PE'],
  ];

  it('does not pass from the start layout', () => {
    open('m5');
    expect(failing().length).toBeGreaterThan(0);
  });

  it('passes with the E-stop dropping K1 through K2', () => {
    const start = open('m5');
    engine.setSave('m5', { ...withWires(start, safety), prog: start.prog + 'Q0.2 = NOT I0.2\n' });
    expect(failing()).toEqual([]);
    expect(passes).toEqual([3]);
  });

  it('fails the hardware check when the E-stop only goes to the PLC', () => {
    const start = open('m5');
    const softOnly = safety
      .filter(([a, b]) => ![a, b].some((p) => p.startsWith('18.') || p === '11.A1'))
      .concat([['8.c0', '11.A1']]);
    engine.setSave('m5', { ...withWires(start, softOnly), prog: start.prog + 'Q0.2 = NOT I0.2\n' });
    expect(failing()).toEqual(['E-stop cuts the contactor in hardware, even with Q0.0 stuck on']);
  });
});

describe('Mission 6: debug a faulty conveyor', () => {
  it('fails as delivered', () => {
    open('m6');
    expect(failing()).toEqual(
      expect.arrayContaining([
        'Pressing Start runs the conveyor',
        'The belt runs forwards',
        'Green lamp lights while the conveyor runs',
        'Conveyor motor earthed (PE)',
      ]),
    );
  });

  it('passes once all four faults are fixed', () => {
    const start = open('m6');
    const fixed = withWires(
      start,
      [['14.12', '7.c1'], ['11.4', '17.V'], ['11.6', '17.W'], ['23.c', '17.PE']],
      [['14.12', '7.c3'], ['11.4', '17.W'], ['11.6', '17.V']],
    );
    engine.setSave('m6', { ...fixed, prog: start.prog.replace('Q0.1 = Q0.2', 'Q0.1 = Q0.0') });
    expect(failing()).toEqual([]);
    expect(passes).toEqual([3]);
  });

  it('still fails with any one fault left in', () => {
    const start = open('m6');
    // Program fixed, wiring fixed except the swapped phases.
    const partly = withWires(start, [['14.12', '7.c1'], ['23.c', '17.PE']], [['14.12', '7.c3']]);
    engine.setSave('m6', { ...partly, prog: start.prog.replace('Q0.1 = Q0.2', 'Q0.1 = Q0.0') });
    expect(failing()).toEqual(['The belt runs forwards']);
  });
});

describe('Stars for workmanship', () => {
  // Mission 1, mounted: 3 main breaker, 4 feed, 5 supply, 6 and 7 circuit breakers, terminals 10-15, lamp 20.
  const mounted = (start: SaveData): SaveData => {
    const [rail] = start.items.filter((i) => i.t === 'railL');
    const at = (id: number, t: string, x: number, h: number) => ({ id, t, x: rail.x + x, y: rail.y + 13 - h / 2 });
    return {
      ...start,
      items: [
        ...start.items.filter((i) => i.t !== 'main'),
        at(3, 'main', 70, 118), at(4, 'feed', 5, 84), at(5, 'psu', 210, 150),
        at(6, 'mcb', 150, 118), at(7, 'mcb', 180, 118),
        at(8, 'stop', 310, 52), at(9, 'stop', 380, 52),
        ...[10, 11, 12, 13, 14].map((id, n) => at(id, 'term', 320 + n * 10, 84)), at(15, 'pe', 370, 84),
      ],
    };
  };
  const wired: [string, string][] = [
    ['4.L1', '3.1'], ['4.L2', '3.3'], ['4.L3', '3.5'],
    ['3.2', '6.1'], ['6.2', '5.L'], ['3.4', '7.1'], ['7.2', '10.t'], ['10.b', '21.1'],
    ['4.N', '5.N'], ['4.PE', '15.t'], ['15.b', '5.PE'],
    ['5.p1', '12.t'], ['12.b', '20.X1'], ['5.m1', '13.t'], ['13.b', '20.X2'],
  ];

  it('gives one star for a cabinet that is mounted but not wired', () => {
    const start = open('m1');
    engine.setSave('m1', mounted(start));
    expect(failing()).toEqual([]);
    expect(passes).toEqual([1]);
    expect(root.querySelector('#verdict')!.textContent).toContain('unwired part');
  });

  it('gives two stars with a warning left and three when the wiring is clean', () => {
    const start = open('m1');
    const build = mounted(start);
    build.items.push({ id: 20, t: 'lampG', x: 100, y: 150 });
    // The second breaker's output goes to a terminal whose other side is open.
    const wires = wired.filter(([, b]) => b !== '21.1');
    engine.setSave('m1', withWires(build, wires));
    expect(passes).toEqual([2]);
    // A distribution block takes it further.
    build.items.push({ id: 21, t: 'mcb', x: build.items[1].x + 420, y: build.items.find((i) => i.t === 'mcb')!.y });
    build.items.push({ id: 22, t: 'distG', x: build.items[1].x + 450, y: build.items.find((i) => i.t === 'feed')!.y });
    build.items.push({ id: 23, t: 'fuse', x: build.items[1].x + 490, y: build.items[1].y + 13 - 48 });
    engine.setSave('m1', withWires(build, [...wired, ['21.2', '22.a'], ['22.b', '23.t'], ['23.b', '22.c']]));
    expect(failing()).toEqual([]);
    expect(passes).toEqual([2, 3]);
  });

  it.each(['ex1', 'ex2', 'ex3', 'ex4'])('finds nothing to improve in %s', (ex) => {
    open(ex);
    expect(root.querySelector('#verdict .st')!.textContent).toBe('★★★');
  });

  it('shows no prices or budgets', () => {
    open('ex1');
    expect(root.textContent).not.toMatch(/€|budget|price/i);
  });
});

describe('Free build', () => {
  const PLC = 'PLC cabinet: powered CPU with a digital output module';
  const MACHINE = 'A machine in the machine diagram: motor, conveyor, pump or valve';
  const DRIVEN = 'Every machine runs from a PLC output, motors earthed (PE)';
  const WIRED = 'No field device, contactor or relay left unwired';

  /** Checks failing when a finished example, changed by `edit`, is a free build. */
  function asFree(example: string, edit: (d: SaveData) => SaveData = (d) => d) {
    const data = edit(open(example));
    engine.destroy();
    TestBed.resetTestingModule();
    open('free');
    engine.setSave('free', data);
    return failing();
  }
  const without = (d: SaveData, ...types: string[]): SaveData => {
    const gone = new Set(d.items.filter((i) => types.includes(i.t)).map((i) => String(i.id)));
    const on = (k: string) => gone.has(k.split('.')[0]);
    return {
      ...d,
      items: d.items.filter((i) => !gone.has(String(i.id))),
      wires: d.wires.filter((w) => !on(w.a) && !on(w.b)),
    };
  };

  it.each(['ex1', 'ex2', 'ex3', 'ex4'])('accepts the finished machine of %s', (ex) => {
    expect(asFree(ex)).toEqual([]);
  });

  it('refuses an empty workspace', () => {
    open('free');
    expect(failing()).toEqual(expect.arrayContaining([PLC, MACHINE, DRIVEN]));
  });

  it('needs a machine, not only buttons and lamps', () => {
    expect(asFree('ex1', (d) => without(d, 'conv'))).toEqual([MACHINE, DRIVEN]);
  });

  it('needs a PLC', () => {
    expect(asFree('ex1', (d) => without(d, 'cpu'))).toEqual(expect.arrayContaining([PLC, DRIVEN]));
  });

  it('needs every machine earthed', () => {
    expect(asFree('ex1', (d) => withWires(d, [], [['23.c', '17.PE']]))).toEqual([DRIVEN]);
  });

  it('needs the contactor switched by the PLC', () => {
    expect(asFree('ex1', (d) => withWires(d, [], [['8.c0', '11.A1']]))).toEqual([DRIVEN]);
  });

  it('refuses a second machine that is not wired', () => {
    const extra = { id: 90, t: 'motor', x: 40, y: 280 };
    expect(asFree('ex1', (d) => ({ ...d, items: [...d.items, extra] }))).toEqual([DRIVEN, WIRED]);
  });
});

describe('Loading another build', () => {
  it('setSave shows the new build instead of saving the old one over it', () => {
    const start = open('m6');
    engine.setSave('m6', { ...start, wires: [], prog: '// replaced\n' });
    const now = engine.snapshot().data;
    expect(now.wires).toEqual([]);
    expect(now.prog).toBe('// replaced\n');
  });

  it('"Restart from the beginning" brings back the start layout', () => {
    const start = open('m6');
    engine.setSave('m6', { ...start, wires: [] });
    (root.querySelector('#restart') as HTMLButtonElement).click();
    expect(engine.snapshot().data.wires.length).toBe(start.wires.length);
  });
});

describe('Moving the PLC', () => {
  /** Drags from one world point to another; the stage has no size here, so its scale stays at 0.6. */
  function drag(id: number, dx: number, dy: number) {
    const at = (type: string, x: number, y: number) =>
      new MouseEvent(type, { bubbles: true, button: 0, clientX: x * 0.6, clientY: y * 0.6 });
    const el = root.querySelector(`.it[data-id="${id}"]`)!;
    el.dispatchEvent(at('pointerdown', 500, 700));
    window.dispatchEvent(at('pointermove', 500 + dx, 700 + dy));
    window.dispatchEvent(at('pointerup', 500 + dx, 700 + dy));
  }
  const rail = { id: 1, t: 'railL', x: 40, y: 700 };
  const setup = () => {
    const d = open('free');
    engine.setSave('free', {
      ...d,
      wires: [],
      items: [rail, { id: 2, t: 'cpu', x: 100, y: 640 }, { id: 3, t: 'di', x: 220, y: 640 }, { id: 4, t: 'dq', x: 266, y: 640 }, { id: 5, t: 'ai', x: 400, y: 640 }],
    });
    // Settle the CPU on the rail's centre line, as if placed by hand.
    const items = engine.snapshot().data.items;
    const w = root.querySelector<HTMLElement>('.it[data-id="1"]')!;
    const y = 700 + parseFloat(w.style.height) / 2 - 80;
    engine.setSave('free', { ...d, wires: [], items: items.map((i) => (i.id === 1 ? i : { ...i, y })) });
  };
  const pos = () => Object.fromEntries(engine.snapshot().data.items.map((i) => [i.id, [i.x, i.y]]));

  it('carries the modules plugged in to it, and only those', () => {
    setup();
    const a = pos();
    drag(2, 10, 0);
    const b = pos();
    expect(b[2]).toEqual([110, a[2][1]]);
    expect(b[3]).toEqual([230, a[3][1]]);
    expect(b[4]).toEqual([276, a[4][1]]);
    expect(b[5]).toEqual(a[5]);
  });

  it('keeps the whole group on the rail', () => {
    setup();
    drag(2, 450, 0); // still over the rail, but too far right for the modules
    const b = pos();
    const w = parseFloat(root.querySelector<HTMLElement>('.it[data-id="1"]')!.style.width);
    expect(b[4][0] + 46).toBeLessThanOrEqual(rail.x + w);
    expect(b[4][0] - b[2][0]).toBe(166);
  });

  it('leaves the PLC where it is when a module is pulled off', () => {
    setup();
    const a = pos();
    drag(4, 200, 0);
    const b = pos();
    expect(b[4]).not.toEqual(a[4]);
    expect([b[2], b[3]]).toEqual([a[2], a[3]]);
  });
});
