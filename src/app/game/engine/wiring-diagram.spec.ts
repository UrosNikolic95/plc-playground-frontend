import { TestBed } from '@angular/core/testing';
import type { SaveData } from '../../core/api.types';
import { WorkbenchComponent } from '../workbench.component';
import { createEngine } from './engine';
import { P } from './parts';
import { wiringDiagram } from './wiring-diagram';

const build = (over: Partial<SaveData>): SaveData => ({ items: [], wires: [], prog: '', run: true, ...over });
const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml');

/** The start layout of a mission or a finished example. */
function start(mid: string): SaveData {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  const f = TestBed.createComponent(WorkbenchComponent);
  f.detectChanges();
  const root = f.nativeElement as HTMLElement;
  root.insertAdjacentHTML('beforeend', '<select id="mission"></select>');
  const nothing = () => undefined;
  const engine = createEngine(root, {
    catalog: { parts: [], missions: [] },
    initial: { mid, saves: {} },
    progress: {},
    save: nothing,
    reset: nothing,
    missionChanged: nothing,
    passed: nothing,
  });
  const { data } = engine.snapshot();
  engine.destroy();
  return data;
}

interface Line {
  wire: number;
  vertical: boolean;
  at: number;
  from: number;
  to: number;
}

/** The straight pieces of every wire. */
function pieces(doc: Document): Line[] {
  return [...doc.querySelectorAll('.wire')].flatMap((p, wire) => {
    const out: Line[] = [];
    let x = 0;
    let y = 0;
    for (const [, c, a, b] of p.getAttribute('d')!.matchAll(/([MHV])([\d.]+)(?: ([\d.]+))?/g)) {
      if (c === 'M') [x, y] = [+a, +b];
      else if (c === 'H') {
        out.push({ wire, vertical: false, at: y, from: Math.min(x, +a), to: Math.max(x, +a) });
        x = +a;
      } else {
        out.push({ wire, vertical: true, at: x, from: Math.min(y, +a), to: Math.max(y, +a) });
        y = +a;
      }
    }
    return out;
  });
}

const overlaps = (lines: Line[]) =>
  lines.flatMap((a, n) =>
    lines
      .slice(n + 1)
      .filter((b) => a.wire !== b.wire && a.vertical === b.vertical && a.at === b.at && a.from <= b.to && b.from <= a.to)
      .map((b) => [a, b]),
  );

describe('wiringDiagram', () => {
  it.each(['ex1', 'ex2', 'ex3', 'ex4', 'm5', 'm6'])('draws every wire of %s once, none on top of another', (mid) => {
    const data = start(mid);
    const doc = parse(wiringDiagram(data)!.svg);
    expect(doc.querySelector('parsererror')).toBeNull();
    expect(doc.querySelectorAll('.wire').length).toBe(data.wires.length);
    expect(overlaps(pieces(doc))).toEqual([]);
  });

  it('keeps wires clear of the symbols', () => {
    for (const mid of ['ex2', 'ex3', 'ex4']) {
      const doc = parse(wiringDiagram(start(mid))!.svg);
      const boxes = [...doc.querySelectorAll('.part')].flatMap((g) => {
        const r = g.querySelector('rect[height="130"]');
        const [x, y] = g.getAttribute('transform')!.match(/[\d.]+/g)!.map(Number);
        return r ? [{ x, y, w: Number(r.getAttribute('width')) }] : [];
      });
      const inside = pieces(doc).filter((l) =>
        boxes.some((b) =>
          l.vertical
            ? l.at >= b.x && l.at <= b.x + b.w && l.from < b.y + 130 && l.to > b.y
            : l.at >= b.y && l.at <= b.y + 130 && l.from < b.x + b.w && l.to > b.x,
        ),
      );
      expect(inside).toEqual([]);
    }
  });

  it('marks both ends of a wire with its number and colour code', () => {
    const doc = parse(
      wiringDiagram(
        build({
          items: [
            { id: 1, t: 'pb', x: 100, y: 100 },
            { id: 2, t: 'distR', x: 300, y: 600 },
            { id: 3, t: 'lampG', x: 200, y: 100 },
          ],
          wires: [
            { id: 4, a: '2.a', b: '1.13', c: 1 },
            { id: 9, a: '1.14', b: '3.X1', c: 6 },
            { id: 10, a: '1.14', b: '8.X1', c: 6 },
          ],
        }),
      )!.svg,
    );
    expect([...doc.querySelectorAll('.mark')].map((m) => m.textContent)).toEqual(['1 RD', '1 RD', '2 VT', '2 VT']);
  });

  it('draws every electrical part and leaves out rails, ducts and other hardware', () => {
    const hidden = ['railL', 'railS', 'ductH', 'ductV', 'stop', 'jmp2', 'jmp3', 'jmp5', 'jmp10', 'tank'];
    for (const t of Object.keys(P)) {
      const d = wiringDiagram(build({ items: [{ id: 1, t, x: 100, y: 100 }] }));
      if (hidden.includes(t)) expect(d, t).toBeNull();
      else {
        const doc = parse(d!.svg);
        expect(doc.querySelector('parsererror'), t).toBeNull();
        expect(doc.querySelectorAll('.part').length, t).toBe(1);
      }
    }
  });

  it('names PLC channels by address and shows jumper bars', () => {
    const doc = parse(wiringDiagram(start('ex1'))!.svg);
    const texts = [...doc.querySelectorAll('.part text')].map((t) => t.textContent);
    expect(texts).toContain('I0.0');
    expect(texts).toContain('Q0.7');
    expect(doc.querySelectorAll('.jumper').length).toBe(1);
  });

  it('keeps markup in a build out of the picture', () => {
    const bad = '"/><script>alert(1)</script>' as never;
    const { svg } = wiringDiagram(
      build({
        items: [{ id: 1, t: 'lvl', x: bad, y: 1, o: { inv: bad } }, { id: 2, t: 'constructor', x: 1, y: 1 }],
        wires: [{ id: bad, a: '1.BN', b: '1.BU', c: bad }],
      }),
    )!;
    expect(svg).not.toContain('script');
    expect(parse(svg).querySelector('parsererror')).toBeNull();
  });
});
