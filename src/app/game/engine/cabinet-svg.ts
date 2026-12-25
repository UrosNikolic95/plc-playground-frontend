import type { SaveData } from '../../core/api.types';
import { PL, pipePaths, Placed, vnorm, WH, wirePath, WW } from './layout';
import { P, WC } from './parts';

/** The gradients the part drawings refer to, as in part-defs.component.ts. */
const DEFS = `<defs>
<linearGradient id="gR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3e7e9"/><stop offset=".55" stop-color="#a9b0b4"/><stop offset="1" stop-color="#cfd4d7"/></linearGradient>
<linearGradient id="gA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#dfe3e5"/><stop offset="1" stop-color="#a7aeb3"/></linearGradient>
<linearGradient id="gB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a4045"/><stop offset="1" stop-color="#23272a"/></linearGradient>
<linearGradient id="gM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ea3c8"/><stop offset="1" stop-color="#46698d"/></linearGradient>
<linearGradient id="cab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d3d7d2"/><stop offset="1" stop-color="#b5bab4"/></linearGradient>
<pattern id="gPE" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#ffd200"/><rect width="4" height="8" fill="#17a046"/></pattern>
<pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#fff" stroke-opacity=".08"/></pattern>
</defs>`;

/** Stacking order, as in the game: rails, ducts, devices, jumpers. */
const LAYER: Record<string, number> = { rail: 1, duct: 2, dev: 3, fld: 3, jmp: 4 };

/**
 * A still picture of a saved build, at rest, as a complete SVG document.
 * The build may be another player's, so only numbers from it and names that
 * match our own part table reach the markup.
 */
export function cabinetSvg(data: SaveData): string {
  const parts = P as Record<string, any>;
  const items: Placed[] = data.items
    .filter((i) => Object.hasOwn(parts, i.t))
    .map((i) => ({
      id: Number(i.id),
      t: i.t,
      x: Number(i.x) || 0,
      y: Number(i.y) || 0,
      w: parts[i.t].w,
      h: parts[i.t].h,
      o: i.t === 'valve' || i.t === 'pump' ? vnorm(i.o) : i.o,
    }));

  const tags = new Map<number, string>();
  const count: Record<string, number> = {};
  for (const i of items) {
    const t = parts[i.t].tg;
    if (t) tags.set(i.id, t + (count[t] = (count[t] ?? 0) + 1));
  }

  const drawn = [...items]
    .sort((a, b) => LAYER[parts[a.t].k] - LAYER[parts[b.t].k])
    .map((i) => {
      const level = Number(i.o?.lv ?? 50);
      const state = i.t === 'tank' ? Math.min(100, Math.max(0, Math.round(level) || 0)) : undefined;
      return `<g transform="translate(${i.x} ${i.y})">${parts[i.t].d(i.w, i.h, state)}${label(i, tags.get(i.id))}</g>`;
    });

  const pipes = items
    .filter((i) => i.t === 'valve' || i.t === 'pump')
    .flatMap((v) => pipePaths(items, v))
    .map(({ d }) => line(d, '#3d454c', 11) + line(d, '#8d959b', 6));

  const wires = data.wires.map((w) => {
    const d = wirePath(items, { id: Number(w.id), a: String(w.a), b: String(w.b) });
    if (!d) return '';
    const colour = WC[w.c]?.[1] || '#5c636a';
    return (
      line(d, '#000', 5.5, ' stroke-opacity=".67"') +
      line(d, colour, 3.2) +
      (w.c === 5 ? line(d, '#ffd200', 1.6, ' stroke-dasharray="7 7"') : '')
    );
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WW}" height="${WH}" viewBox="0 0 ${WW} ${WH}">${DEFS}
<rect width="${WW}" height="${WH}" fill="#2a3036"/><rect width="${WW}" height="400" fill="#17467f"/><rect width="${WW}" height="400" fill="url(#grid)"/>
<rect y="420" width="${WW}" height="800" rx="10" fill="url(#cab)"/><rect x="${PL.x}" y="${PL.y}" width="${PL.w}" height="${PL.h}" fill="#cdd1ca" stroke="#8d928d"/>
${drawn.join('')}${pipes.join('')}${wires.join('')}</svg>`;
}

/** The same picture as an image address: an <img> cannot run anything inside it. */
export const cabinetImage = (data: SaveData) =>
  'data:image/svg+xml,' + encodeURIComponent(cabinetSvg(data));

const line = (d: string, stroke: string, width: number, more = '') =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"${more}/>`;

/** A field device's designation (S1, M1…): above it, or beside a level switch. */
function label(i: Placed, tag?: string) {
  if (!tag || (P as Record<string, any>)[i.t].k !== 'fld') return '';
  const w = 12 + tag.length * 9;
  const x = i.t === 'lvl' ? i.w + 6 : i.w / 2 - w / 2;
  const y = i.t === 'lvl' ? 4 : -28;
  return `<rect x="${x}" y="${y}" width="${w}" height="22" rx="3" fill="#0b2a4f"/><text x="${x + w / 2}" y="${y + 16.5}" font-size="17" font-weight="600" fill="#fff" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,sans-serif">${tag}</text>`;
}
