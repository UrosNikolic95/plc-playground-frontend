import type { SaveData } from '../../core/api.types';
import { cabinetSvg } from './cabinet-svg';
import { P } from './parts';

const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml');
const build = (over: Partial<SaveData>): SaveData => ({ items: [], wires: [], prog: '', run: true, ...over });

describe('cabinetSvg', () => {
  it('draws every part as well-formed XML', () => {
    for (const t of Object.keys(P)) {
      const doc = parse(cabinetSvg(build({ items: [{ id: 1, t, x: 100, y: 100 }] })));
      expect(doc.querySelector('parsererror'), t).toBeNull();
      expect(doc.querySelectorAll('svg > g').length, t).toBe(1);
    }
  });

  it('draws wires between existing terminals and skips the rest', () => {
    const items = [
      { id: 1, t: 'pb', x: 100, y: 100 },
      { id: 2, t: 'di', x: 300, y: 600 },
    ];
    const wires = [
      { id: 1, a: '1.13', b: '2.c0', c: 6 },
      { id: 2, a: '1.13', b: '9.c0', c: 6 },
    ];
    const doc = parse(cabinetSvg(build({ items, wires })));
    expect(doc.querySelectorAll('svg > path[stroke="#8a4fd8"]').length).toBe(1);
  });

  it('keeps markup in a build out of the picture', () => {
    const bad = '"/><script>alert(1)</script>';
    const svg = cabinetSvg(
      build({
        items: [
          { id: 1, t: 'tank', x: 1, y: 1, o: { lv: bad } },
          { id: 2, t: 'valve', x: bad as never, y: 1, o: { a: { tk: 1, at: bad } } },
          { id: 3, t: 'constructor', x: 1, y: 1 },
        ],
        wires: [{ id: 1, a: '2.A1', b: '2.A2', c: bad as never }],
      }),
    );
    expect(svg).not.toContain('script');
    expect(parse(svg).querySelector('parsererror')).toBeNull();
  });
});
