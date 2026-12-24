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

/** Renders the game page (as a guest whose catalog never arrives) and runs an engine on its markup. */
function open(mid: string) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: GameApiService, useValue: { catalog: () => new Promise(() => undefined) } }],
  });
  const f = TestBed.createComponent(GameComponent);
  f.detectChanges();
  root = f.nativeElement as HTMLElement;
  engine = createEngine(root, {
    catalog: { parts: [], missions: [] },
    initial: { mid, saves: {} },
    progress: {},
    save: () => undefined,
    reset: () => undefined,
    missionChanged: () => undefined,
    passed: () => undefined,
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
  });

  it('still fails with any one fault left in', () => {
    const start = open('m6');
    // Program fixed, wiring fixed except the swapped phases.
    const partly = withWires(start, [['14.12', '7.c1'], ['23.c', '17.PE']], [['14.12', '7.c3']]);
    engine.setSave('m6', { ...partly, prog: start.prog.replace('Q0.1 = Q0.2', 'Q0.1 = Q0.0') });
    expect(failing()).toEqual(['The belt runs forwards']);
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
