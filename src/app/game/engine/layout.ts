import { P } from './parts';

/**
 * Where things are in the cabinet world, and the paths of wires and pipes.
 * Shared by the engine and the read-only drawing in cabinet-svg.ts.
 */

export const WW = 1040;
export const WH = 1220;
/** Machine area. */
export const MA = { x: 0, y: 0, w: 1040, h: 400 };
/** Mounting plate. */
export const PL = { x: 20, y: 470, w: 1000, h: 700 };

export interface Placed {
  id: number;
  t: string;
  x: number;
  y: number;
  w: number;
  h: number;
  o?: any;
}

export interface Point {
  x: number;
  y: number;
}

/** A terminal; `m` when it is in the machine area. */
export interface PortPoint extends Point {
  m: boolean;
}

/** Position of terminal "itemId.port", or null if there is none. */
export function portXY(items: Placed[], key: string): PortPoint | null {
  const [id, n] = key.split('.');
  const i = items.find((i) => i.id === +id);
  if (!i) return null;
  const p = (P as any)[i.t].ports.find((p: [string, number, number]) => p[0] === n);
  return p ? { x: i.x + p[1], y: i.y + p[2], m: i.y < PL.y } : null;
}

/** Corner points of a wire from A to B through the nearest ducts, shifted by `o`. */
export function route(items: Placed[], A: PortPoint, B: PortPoint, o: number): Point[] {
  const H = items.filter((i) => i.t === 'ductH');
  const Vd = items.filter((i) => i.t === 'ductV');
  const chan = (p: Point) => {
    let b: Placed | null = null;
    let bd = 1e9;
    for (const d of H) {
      const dd = Math.abs(p.y - (d.y + d.h / 2)) + (p.x < d.x - 40 || p.x > d.x + d.w + 40 ? 600 : 0);
      if (dd < bd) {
        bd = dd;
        b = d;
      }
    }
    return bd < 400 ? b : null;
  };
  const vx = (x: number, d?: Placed) => {
    let b: Placed | null = null as Placed | null;
    let bd = 1e9;
    for (const v of Vd) {
      const dd = Math.abs(v.x + v.w / 2 - x);
      if (dd < bd) {
        bd = dd;
        b = v;
      }
    }
    return b ? b.x + b.w / 2 : d ? d.x + 10 : x;
  };
  if (A.m && B.m) {
    const y = Math.max(A.y, B.y) + 18 + o;
    return [A, { x: A.x, y }, { x: B.x, y }, B];
  }
  if (B.m) [A, B] = [B, A];
  if (A.m) {
    const gy = PL.y - 24 + o * 0.6;
    const d = chan(B);
    if (!d) return [A, { x: A.x, y: gy }, { x: B.x, y: gy }, B];
    const c = d.y + d.h / 2 + o;
    const ex = vx(B.x, d) + o;
    return [A, { x: A.x, y: gy }, { x: ex, y: gy }, { x: ex, y: c }, { x: B.x, y: c }, B];
  }
  const da = chan(A);
  const db = chan(B);
  if (!da || !db) {
    const y = (da ? da.y + da.h / 2 : db ? db.y + db.h / 2 : (A.y + B.y) / 2) + o;
    return [A, { x: A.x, y }, { x: B.x, y }, B];
  }
  const ca = da.y + da.h / 2 + o;
  const cb = db.y + db.h / 2 + o;
  if (da === db) return [A, { x: A.x, y: ca }, { x: B.x, y: ca }, B];
  const ex = vx((A.x + B.x) / 2, da.x < db.x ? da : db) + o;
  return [A, { x: A.x, y: ca }, { x: ex, y: ca }, { x: ex, y: cb }, { x: B.x, y: cb }, B];
}

/** Path data of a wire; the id spreads wires sharing a duct. */
export function wirePath(items: Placed[], w: { id: number; a: string; b: string }): string | null {
  const A = portXY(items, w.a);
  const B = portXY(items, w.b);
  if (!A || !B) return null;
  const pts = route(items, A, B, (((w.id * 7) % 9) - 4) * 2.5);
  return 'M' + pts.map((p) => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('L');
}

/** The pipes of a valve or pump: which end, and its path to the tank it is piped to. */
export function pipePaths(items: Placed[], v: Placed): { end: 'a' | 'b'; d: string }[] {
  const pp = (P as any)[v.t].pp || [[0, 44], [60, 44]];
  const out: { end: 'a' | 'b'; d: string }[] = [];
  for (const end of ['a', 'b'] as const) {
    const e = v.o?.[end];
    const t = e && items.find((i) => i.id === e.tk);
    if (!t || t.t !== 'tank') continue;
    const q = pp[end === 'a' ? 0 : 1];
    const E = { x: v.x + q[0], y: v.y + q[1] };
    const top = e.at === 'top';
    const T = top ? { x: t.x + 50, y: t.y } : { x: t.x + t.w / 2, y: t.y + t.h };
    const sx = E.x < t.x + t.w / 2 ? t.x - (top ? 14 : 26) : t.x + t.w + (top ? 14 : 26);
    const sy = top ? t.y - 18 : t.y + t.h + 18;
    const pts =
      (top && E.y <= t.y) || (!top && E.y >= t.y + t.h)
        ? [E, { x: T.x, y: E.y }, T]
        : [E, { x: sx, y: E.y }, { x: sx, y: sy }, { x: T.x, y: sy }, T];
    out.push({ end, d: 'M' + pts.map((p) => p.x + ' ' + p.y).join('L') });
  }
  return out;
}

/** Valve/pump settings in today's shape; older saves had one tank and a mode. */
export function vnorm(o: any) {
  if (!o) return { a: null, b: null, rt: 10 };
  if ('tk' in o)
    return {
      a: o.tk ? { tk: o.tk, at: o.md === 'fill' ? 'top' : 'bottom' } : null,
      b: null,
      rt: o.rt || 10,
    };
  return { a: o.a ? { ...o.a } : null, b: o.b ? { ...o.b } : null, rt: o.rt || 10 };
}
