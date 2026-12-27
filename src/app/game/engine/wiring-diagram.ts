import type { SaveData } from '../../core/api.types';
import { P, WC } from './parts';
import { boxSymbol, fieldSymbol, H, LINE, text } from './symbols';

/**
 * The wiring diagram of a build: a sheet with a technical symbol per part and
 * numbered, colour-coded wires. It has a layout of its own. Parts stand in
 * rows, the machine on top and a row per DIN rail below it, and wires run
 * between the rows:
 *
 * - Every other row is shifted by half a grid step, so the vertical lines that
 *   meet between two rows never share an x.
 * - Each horizontal line gets a track of its own, evenly spaced.
 * - A wire crosses a row through a gap between parts, in a lane of its own.
 *
 * So wires cross, but never run on top of each other.
 */

/** Distance between the terminals of a part. */
export const PIN = 40;
/** Distance between wires crossing a row side by side. */
const LANE = 20;
/** Distance between horizontal wires. */
const TRACK = 14;
/** Room beside a row for the wire markings at its terminals. */
const MARKS = 66;
const LEFT = 70;
const MAX_ROW = 1850;

/** Colour codes after IEC 60757, in the order of the game's wire colours. */
const CODES: [code: string, name: string][] = [
  ['GY', 'grey'],
  ['RD', 'red, +24 V'],
  ['DBU', 'dark blue, 0 V'],
  ['BN', 'brown, phase'],
  ['BU', 'light blue, N'],
  ['GNYE', 'green-yellow, PE'],
  ['VT', 'violet, signal'],
];

/** Letters of the parts the game itself does not tag. */
const LETTER: Record<string, string> = {
  feed: 'X', main: 'Q', mcb: 'F', fuse: 'F', psu: 'G', cpu: 'A', di: 'A', dq: 'A', ai: 'A', sw: 'A',
  term: 'X', pe: 'X', distR: 'X', distB: 'X', distG: 'X', distPE: 'X',
};
const MODULES = ['di', 'dq', 'ai'];
const STRIP = ['term', 'pe'];

interface Part {
  id: number;
  t: string;
  /** Position on the sheet; `gx`, `gy` are where it is in the game. */
  x: number;
  w: number;
  gx: number;
  gy: number;
  gw: number;
  tag: string;
  inverted: boolean;
  top: string[];
  bottom: string[];
  /** Printed terminal names that differ from the terminal's key. */
  names: Record<string, string>;
  /** Stands right against the part before it: no wire passes between them. */
  joined: boolean;
}

interface Row {
  y: number;
  parts: Part[];
  machine: boolean;
  /** Wires crossing the row through each gap: before the first part, …, after the last. */
  gaps: { x: number; lanes: { want: number; at: number }[] }[];
}

interface End {
  row: number;
  part: Part;
  col: number;
  top: boolean;
}

/** The diagram as a complete SVG document, or null when the build has no electrical parts. */
export function wiringDiagram(data: SaveData): { svg: string; width: number; height: number } | null {
  const table = P as Record<string, any>;
  const items = data.items
    .filter((i) => Object.hasOwn(table, i.t))
    .map((i) => ({ ...i, id: Number(i.id), x: Number(i.x) || 0, y: Number(i.y) || 0, w: table[i.t].w as number, h: table[i.t].h as number }));

  const count: Record<string, number> = {};
  const parts: Part[] = [];
  for (const i of items) {
    // Rails, ducts, end stops and jumpers are no components; tanks have no wiring.
    const letter: string | undefined = table[i.t].tg ?? LETTER[i.t];
    if (!letter) continue;
    const tag = letter + (count[letter] = (count[letter] ?? 0) + 1);
    if (i.t === 'tank') continue;
    const { top, bottom } = pins(i.t);
    parts.push({
      id: i.id, t: i.t, tag, top, bottom, names: names(i.t), joined: false, x: 0,
      w: Math.max(top.length, bottom.length, i.t === 'cpu' || i.t === 'sw' ? 3 : 1) * PIN,
      gx: i.x, gy: i.y + i.h / 2, gw: i.w,
      inverted: !!(i.o as { inv?: unknown } | undefined)?.inv,
    });
  }
  if (!parts.length) return null;

  const isField = (p: Part) => table[p.t].k === 'fld';
  const cabinet = parts.filter((p) => !isField(p));
  const rails = items.filter((i) => table[i.t].k === 'rail');
  const plugged = address(cabinet, rails);
  const bridges = items
    .filter((i) => table[i.t].k === 'jmp')
    .map((j) =>
      cabinet
        .filter((p) => p.t === 'term' && Math.abs(p.gy - (j.y + j.h / 2)) < 1 && p.gx > j.x - 1 && p.gx + p.gw < j.x + j.w + 1)
        .sort((a, b) => a.gx - b.gx),
    )
    .filter((b) => b.length > 1);

  const rows = [
    ...split(parts.filter(isField), () => false).map((r) => newRow(r, true)),
    ...railRows(cabinet)
      .flatMap((r) => split(r, (a, b) => plugged.has(b.id) || bridges.some((x) => x.includes(a) && x.includes(b))))
      .map((r) => newRow(r, false)),
  ];
  for (const { parts: list } of rows)
    list.forEach((p, n) => {
      const before = list[n - 1];
      p.joined = !!before && (plugged.has(p.id) || (STRIP.includes(p.t) && STRIP.includes(before.t)));
    });
  place(rows);

  /* ---------- wires: the lanes they take through the rows, then their tracks ---------- */
  const ends = new Map<string, End>();
  rows.forEach((r, row) => {
    for (const part of r.parts) {
      part.top.forEach((k, col) => ends.set(part.id + '.' + k, { row, part, col, top: true }));
      part.bottom.forEach((k, col) => ends.set(part.id + '.' + k, { row, part, col, top: false }));
    }
  });
  const pinX = (e: End) => e.part.x + PIN / 2 + e.col * PIN;
  /** The space above a row has the row's number, the one below it the next. */
  const space = (e: End) => (e.top ? e.row : e.row + 1);

  const wires = [...data.wires]
    .map((w) => ({ id: Number(w.id) || 0, c: Object.hasOwn(CODES, w.c) ? Number(w.c) : 0, a: ends.get(String(w.a)), b: ends.get(String(w.b)) }))
    .sort((p, q) => p.id - q.id)
    .flatMap(({ c, a, b }) => (a && b ? [space(a) <= space(b) ? { c, a, b } : { c, a: b, b: a }] : []))
    .map((w, n) => {
      const from = pinX(w.a);
      const to = pinX(w.b);
      const crossed = space(w.b) - space(w.a);
      const lanes = Array.from({ length: crossed }, (_, k) => {
        const want = from + ((to - from) * (k + 1)) / (crossed + 1);
        const row = rows[space(w.a) + k];
        const open = row.gaps.filter((_, g) => !row.parts[g]?.joined);
        const gap = open.reduce((p, q) => (Math.abs(q.x - want) < Math.abs(p.x - want) ? q : p));
        const lane = { want, at: 0 };
        gap.lanes.push(lane);
        return lane;
      });
      return { ...w, mark: `${n + 1} ${CODES[w.c][0]}`, lanes };
    });
  const width = Math.max(place(rows), 760);

  const runs: { space: number; from: number; to: number; track: number }[][] = wires.map((w) => {
    const xs = [pinX(w.a), ...w.lanes.map((l) => l.at), pinX(w.b)];
    return xs.slice(1).map((x, k) => ({ space: space(w.a) + k, from: xs[k], to: x, track: 0 }));
  });
  const marked = new Set(wires.flatMap((w) => [w.a, w.b]).map((e) => e.row + (e.top ? 't' : 'b')));
  const roomBelow = (row: number) => (marked.has(row + 'b') ? MARKS : LANE);
  const roomAbove = (row: number) => (marked.has(row + 't') ? MARKS : LANE);
  let y = 30;
  const trackY: number[] = [];
  for (let s = 0; s <= rows.length; s++) {
    const tracks = assignTracks(runs.flat().filter((r) => r.space === s));
    if (s > 0) y += roomBelow(s - 1);
    trackY.push(y);
    y += Math.max(0, tracks - 1) * TRACK;
    if (s < rows.length) {
      y += roomAbove(s);
      rows[s].y = y;
      y += H;
    }
  }

  /* ---------- drawing ---------- */
  const lines = wires.map((w, n) => {
    const edge = (e: End) => rows[e.row].y + (e.top ? 0 : H);
    let d = `M${pinX(w.a)} ${edge(w.a)}`;
    for (const r of runs[n]) d += `V${trackY[r.space] + r.track * TRACK}H${r.to}`;
    d += `V${edge(w.b)}`;
    const colour = WC[w.c][1] || '#5c636a';
    return `<path class="wire" d="${d}" fill="none" stroke="${colour}" stroke-width="1.6"/>`;
  });
  const marks = wires.flatMap((w) =>
    [w.a, w.b].map((e) => {
      const x = pinX(e) + 11;
      const at = rows[e.row].y + (e.top ? -7 : H + 7);
      return `<text class="mark" transform="translate(${x} ${at}) rotate(-90)" font-size="10.5" text-anchor="${e.top ? 'start' : 'end'}">${w.mark}</text>`;
    }),
  );
  const symbols = rows.flatMap((r) =>
    r.parts.map((p) => {
      const drawn = r.machine ? fieldSymbol(p.t, p.inverted) : boxSymbol(p.t, p.w);
      // Beside the line that goes on into the symbol, or centred where there is none.
      const [shift, anchor] = [...MODULES, 'cpu', 'psu'].includes(p.t) ? [0, 'middle'] : [4, 'start'];
      const name = (k: string, c: number, y: number) => text(c * PIN + PIN / 2 + shift, y, p.names[k] ?? k, 9, anchor);
      const names = [...p.top.map((k, c) => name(k, c, 13)), ...p.bottom.map((k, c) => name(k, c, H - 5))];
      return `<g class="part" transform="translate(${p.x} ${r.y})">${drawn}${names.join('')}${tagText(p, r.machine)}</g>`;
    }),
  );
  const rowOf = new Map(rows.flatMap((r) => r.parts.map((p) => [p, r] as const)));
  const jumpers = bridges.map((b, n) => {
    const at = rowOf.get(b[0])!.y + 38 + (n % 2) * 8;
    const dots = b.map((p) => `<circle cx="${p.x + PIN / 2}" cy="${at}" r="3" fill="${LINE}"/>`);
    return `<path class="jumper" d="M${b[0].x + PIN / 2} ${at}H${b[b.length - 1].x + PIN / 2}" stroke="${LINE}" stroke-width="2.4"/>${dots.join('')}`;
  });
  const titles = rows.flatMap((r, n) =>
    n && rows[n - 1].machine === r.machine
      ? []
      : [`<text transform="translate(34 ${r.y + H / 2}) rotate(-90)" font-size="13" font-weight="700" text-anchor="middle">${r.machine ? 'MACHINE' : 'CABINET +CP1'}</text>`],
  );

  const used = [...new Set(wires.map((w) => w.c))].sort();
  const legendY = y + 26;
  const legend = used.map((c, n) => {
    const x = LEFT + (n % 4) * 170;
    const ly = legendY + Math.floor(n / 4) * 20;
    return `<path d="M${x} ${ly - 4}h22" stroke="${WC[c][1] || '#5c636a'}" stroke-width="2.4"/>${text(x + 28, ly, `${CODES[c][0]} = ${CODES[c][1]}`, 11, 'start')}`;
  });
  const height = legendY + Math.ceil(used.length / 4) * 20 + 10;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Arial,Helvetica,sans-serif" fill="${LINE}">
<rect width="${width}" height="${height}" fill="#fff"/><rect x="8" y="8" width="${width - 16}" height="${height - 16}" fill="none" stroke="${LINE}"/>
${lines.join('')}${symbols.join('')}${jumpers.join('')}${marks.join('')}${titles.join('')}${legend.join('')}</svg>`;
  return { svg, width, height };
}

/** Terminals along the top and the bottom of a part's symbol, left to right. */
function pins(t: string): { top: string[]; bottom: string[] } {
  if (t === 'cont') return { top: ['A1', '1', '3', '5', '13'], bottom: ['A2', '2', '4', '6', '14'] };
  const part = (P as Record<string, any>)[t];
  const ports: [string, number, number][] = part.ports;
  // Machine parts stand in the top row, so their wires all leave downwards.
  const above = (p: [string, number, number]) => part.k !== 'fld' && p[2] < part.h / 2;
  return { top: ports.filter(above).map((p) => p[0]), bottom: ports.filter((p) => !above(p)).map((p) => p[0]) };
}

function names(t: string): Record<string, string> {
  if (t === 'psu') return { p1: '+', p2: '+', m1: '−', m2: '−' };
  if (t.startsWith('dist')) return { a: '1', b: '2', c: '3', d: '4', e: '5', f: '6' };
  if (t === 'term' || t === 'pe') return { t: '1', b: '2' };
  if (t === 'fuse') return { t: '1', b: '2' };
  if (MODULES.includes(t)) return Object.fromEntries([...Array(8)].map((_, n) => ['c' + n, '.' + n]));
  return {};
}

/** Names the channels of the modules plugged in to the CPU (I0.0…) and returns those modules. */
function address(cabinet: Part[], rails: { x: number; y: number; w: number; h: number }[]): Set<number> {
  const plugged = new Set<number>();
  const cpu = cabinet.find(
    (p) => p.t === 'cpu' && rails.some((r) => Math.abs(r.y + r.h / 2 - p.gy) < 1 && p.gx > r.x - 1 && p.gx + p.gw < r.x + r.w + 1),
  );
  if (!cpu) return plugged;
  const next: Record<string, number> = { I: 0, Q: 0, IW: 0 };
  let edge = cpu.gx + cpu.gw;
  for (;;) {
    const m = cabinet.find((p) => MODULES.includes(p.t) && !plugged.has(p.id) && Math.abs(p.gy - cpu.gy) < 1 && Math.abs(p.gx - edge) < 1);
    if (!m) return plugged;
    const kind = m.t === 'di' ? 'I' : m.t === 'dq' ? 'Q' : 'IW';
    const byte = next[kind]++;
    if (kind !== 'IW') for (let c = 0; c < 8; c++) m.names['c' + c] = `${kind}${byte}.${c}`;
    plugged.add(m.id);
    edge += m.gw;
  }
}

/** Cabinet parts of similar height share a row, as they do on a rail. */
function railRows(cabinet: Part[]): Part[][] {
  const rows: Part[][] = [];
  for (const p of [...cabinet].sort((a, b) => a.gy - b.gy)) {
    const row = rows[rows.length - 1];
    if (row && p.gy - row[0].gy < 50) row.push(p);
    else rows.push([p]);
  }
  return rows;
}

/** Sorts a row left to right and breaks it where it gets too long, but not between parts to `keep` together. */
function split(row: Part[], keep: (a: Part, b: Part) => boolean): Part[][] {
  const out: Part[][] = [];
  let length = 0;
  let last: Part | undefined;
  for (const p of [...row].sort((a, b) => a.gx - b.gx)) {
    if (!last || (length + p.w > MAX_ROW && !keep(last, p))) {
      out.push([]);
      length = 0;
    }
    out[out.length - 1].push(p);
    length += p.w + PIN;
    last = p;
  }
  return out;
}

const newRow = (parts: Part[], machine: boolean): Row => ({
  y: 0,
  parts,
  machine,
  gaps: Array.from({ length: parts.length + 1 }, () => ({ x: 0, lanes: [] })),
});

/** Sets the x of parts and lanes, widening gaps to the lanes in them. Returns the sheet's width. */
function place(rows: Row[]): number {
  let width = 0;
  rows.forEach((row, n) => {
    let x = LEFT + (n % 2) * (LANE / 2);
    row.gaps.forEach((gap, g) => {
      const part = row.parts[g] as Part | undefined;
      gap.x = x;
      gap.lanes.sort((a, b) => a.want - b.want).forEach((l, k) => (l.at = x + LANE * (k + 1)));
      if (!part?.joined) x += LANE * (Math.max(1, gap.lanes.length) + 1);
      if (part) {
        part.x = x;
        x += part.w;
      }
    });
    width = Math.max(width, x);
  });
  return width + 20;
}

/** Puts each horizontal line on the first track free along its length. Returns the number of tracks. */
function assignTracks(runs: { from: number; to: number; track: number }[]): number {
  const ends: number[] = [];
  const left = (r: { from: number; to: number }) => Math.min(r.from, r.to);
  for (const r of runs.sort((a, b) => left(a) - left(b))) {
    let t = ends.findIndex((e) => e < left(r));
    if (t < 0) t = ends.length;
    ends[t] = Math.max(r.from, r.to);
    r.track = t;
  }
  return ends.length;
}

function tagText(p: Part, machine: boolean): string {
  const big = 'font-size="13" font-weight="700" text-anchor="middle"';
  if (machine) return `<text x="20" y="26" ${big}>${p.tag}</text>`;
  // One terminal wide: the tag stands beside the line through the symbol.
  // On a fuse or earth terminal, above the symbol.
  const at = p.t === 'fuse' || p.t === 'pe' ? 38 : H / 2 + 22;
  if (p.w === PIN) return `<text transform="translate(35 ${at}) rotate(-90)" font-size="11" font-weight="700" text-anchor="middle">${p.tag}</text>`;
  return `<text x="${PIN}" y="35" ${big}>${p.tag}</text>`;
}
