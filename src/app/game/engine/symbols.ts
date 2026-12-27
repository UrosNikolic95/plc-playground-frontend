/**
 * Circuit symbols of the wiring diagram, in the style of IEC 60617. Each is
 * drawn in a cell H high with its terminals 40 apart, the first at x = 20:
 * cabinet parts as a box, machine parts as a bare symbol with its terminals
 * at the bottom edge.
 */

/** Height of a row of symbols. */
export const H = 130;
export const LINE = '#16191b';

const MID = 72;
const path = (d: string, more = '') => `<path d="${d}" fill="none" stroke="${LINE}" stroke-width="1.5"${more}/>`;
const circle = (x: number, y: number, r: number, fill = '#fff') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${LINE}" stroke-width="1.5"/>`;
const rect = (x: number, y: number, w: number, h: number) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="${LINE}" stroke-width="1.5"/>`;
const dashed = (d: string) => path(d, ' stroke-dasharray="4 3"');
const dot = (x: number, y: number) => circle(x, y, 2.4, LINE);
export const text = (x: number, y: number, s: string, size = 11, anchor = 'middle') =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}">${s}</text>`;

/** A normally open contact in a vertical line; `head` is drawn on its fixed side. */
const contact = (x: number, head = '') =>
  path(`M${x} 0V${MID - 12}M${x} ${H}V${MID + 12}L${x - 10} ${MID - 11}`) + head;
/** Power contact of a contactor, and of a circuit breaker. */
const power = (x: number) => contact(x, path(`M${x} ${MID - 20}a4 4 0 0 0 0 8`));
const breaker = (x: number) => contact(x, path(`M${x - 4} ${MID - 16}l8 8m0 -8l-8 8`));
/** Relay coil between A1 and A2. */
const coil = (x: number) => path(`M${x} 0V${H}`) + rect(x - 13, MID - 8, 26, 16);
const earth = (x: number, y: number) => path(`M${x - 9} ${y}h18m-15 4h12m-9 4h6`);

export function boxSymbol(t: string, w: number): string {
  return rect(0, 0, w, H) + inside(t, w);
}

function inside(t: string, w: number): string {
  const mid = w / 2;
  switch (t) {
    case 'feed':
      return text(mid, 66, '3/N/PE ~ 50 Hz') + text(mid, 82, '400/230 V') + [0, 1, 2, 3, 4].map((n) => path(`M${20 + n * 40} ${H}V108`) + circle(20 + n * 40, 104, 4)).join('');
    case 'main':
      return [20, 60, 100].map(breaker).join('') + dashed(`M15 ${MID}H95`) + text(80, 106, 'C32', 9);
    case 'mcb':
      return breaker(20);
    case 'fuse':
      return path(`M20 0V${H}`) + `<rect x="14" y="${MID - 16}" width="12" height="32" fill="none" stroke="${LINE}" stroke-width="1.5"/>`;
    case 'psu':
      return rect(50, 46, 60, 44) + path('M50 90L110 46') + text(66, 63, '~', 16) + text(94, 84, '⎓', 14) + text(80, 104, '230 V AC / 24 V DC', 9);
    case 'cpu':
      return text(mid, 70, 'PLC') + text(mid, 86, 'CPU');
    case 'di':
      return text(mid, 70, 'DI 8 × 24 V DC');
    case 'dq':
      return text(mid, 70, 'DQ 8 × 24 V DC');
    case 'ai':
      return text(mid, 70, 'AI 4 × 0–10 V');
    case 'sw':
      return text(mid, 70, 'ETHERNET') + text(mid, 86, 'SWITCH');
    case 'cont':
      return coil(20) + [60, 100, 140].map(power).join('') + contact(180) + dashed(`M33 ${MID}H175`);
    case 'rel':
      return coil(20) + contact(60) + dashed(`M33 ${MID}H55`);
    case 'term':
      return path(`M20 0V${H}`) + circle(20, MID, 5);
    case 'pe':
      return path(`M20 0V${H}`) + circle(20, MID, 5) + earth(20, 90);
    default: {
      // Distribution blocks: all six terminals on one bar.
      const xs = [20, 60, 100];
      const label = { distR: '+24 V', distB: '0 V', distG: 'L', distPE: 'PE' }[t] ?? '';
      return xs.map((x) => path(`M${x} 0V${H}`) + dot(x, MID)).join('') + path(`M20 ${MID}H100`, ' style="stroke-width:3"') + text(80, 35, label, 10);
    }
  }
}

const Y = 86;
/** A contact between terminals 1 and 2 of a machine part, with its actuator above it. */
function switchSymbol(closed: boolean, actuator: string): string {
  const blade = closed ? `L54 ${Y - 8}M52 ${Y}V${Y - 11}` : `L50 ${Y - 12}`;
  return path(`M20 ${H}V${Y}H28${blade}M60 ${H}V${Y}H52`) + dashed(`M40 ${Y - 6}V56`) + actuator;
}

/** A three-wire sensor: supply BN and BU, output BK. */
function sensor(sign: string, closed: boolean): string {
  const blade = closed ? 'L96 74M94 82V71' : 'L92 70';
  return (
    rect(6, 44, 108, 58) +
    path(`M20 ${H}V102M60 ${H}V102M100 ${H}V82H94M64 82H72${blade}`) + sign + dashed('M50 72H78')
  );
}

function machine(more: string): string {
  return (
    path(`M20 ${H}V66H54M60 ${H}V80M100 ${H}V80M140 ${H}V66H106`) +
    circle(80, 66, 26) + text(80, 64, 'M', 16) + text(80, 80, '3 ~', 12) + more
  );
}

export function fieldSymbol(t: string, inverted: boolean): string {
  switch (t) {
    case 'pb':
      return switchSymbol(false, path('M31 62V56H49V62'));
    case 'pbs':
      return switchSymbol(true, path('M31 62V56H49V62'));
    case 'estop':
      return switchSymbol(true, path('M28 56A12 10 0 0 1 52 56Z'));
    case 'sel':
      return switchSymbol(false, path('M31 62V56H49V50'));
    case 'limit':
      return switchSymbol(false, path('M40 56l-7 -12h14z'));
    case 'prox':
      return sensor(path('M36 58l14 14l-14 14l-14 -14zM30 72h12'), false);
    case 'photo':
      return sensor(path('M22 62L38 72M33 73l5 -1l-2 -5M22 74L38 84M33 85l5 -1l-2 -5M42 60V88'), false);
    case 'lvl':
      return sensor(path('M20 64h28M20 78q4 -5 8 0t8 0t8 0M34 64l-4 -6h8zM22 86h20'), inverted);
    case 'lampG':
    case 'lampR':
      return (
        path(`M20 ${H}V${Y}H26M60 ${H}V${Y}H54`) + circle(40, Y, 14) +
        path(`M30.1 ${Y - 9.9}l19.8 19.8M49.9 ${Y - 9.9}l-19.8 19.8`) + text(40, 64, t === 'lampG' ? 'GN' : 'RD', 10)
      );
    case 'valve':
      return path(`M20 ${H}V94H27M60 ${H}V94H53`) + rect(27, 85, 26, 18) + dashed('M40 85V60') + path('M26 48V68L54 48V68Z');
    case 'conv':
      return machine(dashed('M80 40V26') + path('M56 10H104M56 24H104') + circle(56, 17, 7) + circle(104, 17, 7));
    case 'pump':
      return machine(dashed('M80 40V30') + circle(80, 18, 12) + path('M80 6L90.4 24H69.6Z'));
    default:
      return machine('');
  }
}
