import { KeyedCache, morph, parseSvg, renderKeyed } from './dom-patch';

const host = () => {
  const [svg] = parseSvg('<svg><g id="wg"></g></svg>');
  document.body.replaceChildren(svg);
  return svg.firstElementChild!;
};

describe('morph', () => {
  it('keeps the element and updates attributes when the shape matches', () => {
    const [svg] = parseSvg('<svg viewBox="0 0 10 10"><rect y="5" height="5"/></svg>');
    document.body.replaceChildren(svg);
    const rect = svg.firstElementChild;
    const out = morph(svg, '<svg viewBox="0 0 10 10"><rect y="2" height="8"/></svg>');
    expect(out).toBe(svg);
    expect(svg.firstElementChild).toBe(rect);
    expect(rect!.getAttribute('y')).toBe('2');
    expect(rect!.getAttribute('height')).toBe('8');
  });

  it('removes attributes the new markup no longer has', () => {
    const [svg] = parseSvg('<svg><path d="M0 0" stroke-dasharray="10 6"/></svg>');
    document.body.replaceChildren(svg);
    morph(svg, '<svg><path d="M0 0"/></svg>');
    expect(svg.firstElementChild!.hasAttribute('stroke-dasharray')).toBe(false);
  });

  it('replaces the element when the shape differs', () => {
    const [svg] = parseSvg('<svg><rect/></svg>');
    document.body.replaceChildren(svg);
    const out = morph(svg, '<svg><rect/><rect/></svg>');
    expect(out).not.toBe(svg);
    expect(document.body.firstElementChild).toBe(out);
    expect(out.children.length).toBe(2);
  });
});

describe('renderKeyed', () => {
  it('reuses unchanged pieces and rebuilds changed ones', () => {
    const g = host();
    const cache: KeyedCache = new Map();
    renderKeyed(g, cache, [
      ['a', '<circle r="1"/>'],
      ['b', '<circle r="2"/>'],
    ]);
    const [a, b] = [...g.children];
    expect(a.namespaceURI).toBe('http://www.w3.org/2000/svg');
    renderKeyed(g, cache, [
      ['a', '<circle r="1"/>'],
      ['b', '<circle r="3"/>'],
    ]);
    expect(g.children[0]).toBe(a);
    expect(g.children[1]).not.toBe(b);
    expect(g.children[1].getAttribute('r')).toBe('3');
  });

  it('follows the new order and drops vanished pieces', () => {
    const g = host();
    const cache: KeyedCache = new Map();
    renderKeyed(g, cache, [
      ['a', '<g id="a"/>'],
      ['b', '<g id="b"/>'],
      ['c', '<g id="c"/>'],
    ]);
    renderKeyed(g, cache, [
      ['c', '<g id="c"/>'],
      ['a', '<g id="a2"/>'],
    ]);
    expect([...g.children].map((e) => e.id)).toEqual(['c', 'a2']);
    expect([...cache.keys()].sort()).toEqual(['a', 'c']);
  });
});
