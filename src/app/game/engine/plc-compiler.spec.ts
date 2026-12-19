import { compile, ScanContext } from './plc-compiler';

const ctx = (I: Record<string, boolean> = {}): ScanContext => ({ I, Q: {}, M: {}, T: {}, dt: 100 });

describe('PLC compiler', () => {
  it('runs a self-holding start/stop circuit', () => {
    const p = compile('Q0.0 = (I0.0 OR Q0.0) AND I0.1 // start, stop NC');
    expect(p.errs).toEqual([]);
    expect(p.n).toBe(1);
    const c = ctx({ 'I0.0': true, 'I0.1': true });
    p.fn!(c);
    expect(c.Q['Q0.0']).toBe(true);
    c.I['I0.0'] = false;
    p.fn!(c);
    expect(c.Q['Q0.0']).toBe(true);
    c.I['I0.1'] = false;
    p.fn!(c);
    expect(c.Q['Q0.0']).toBe(false);
  });

  it('supports SET/RESET and symbol operators', () => {
    const p = compile('SET M0.0 = I0.0 & !I0.1\nRESET M0.0 = I0.1 | 0');
    const c = ctx({ 'I0.0': true });
    p.fn!(c);
    expect(c.M['M0.0']).toBe(true);
    c.I['I0.0'] = false;
    p.fn!(c);
    expect(c.M['M0.0']).toBe(true);
    c.I['I0.1'] = true;
    p.fn!(c);
    expect(c.M['M0.0']).toBe(false);
  });

  it('times TON and TOF', () => {
    const p = compile('Q0.0 = TON(I0.0, 300ms)\nQ0.1 = TOF(I0.0, 1s)');
    const c = ctx({ 'I0.0': true });
    p.fn!(c);
    p.fn!(c);
    expect(c.Q['Q0.0']).toBe(false);
    p.fn!(c);
    expect(c.Q['Q0.0']).toBe(true);
    expect(c.Q['Q0.1']).toBe(true);
    c.I['I0.0'] = false;
    for (let k = 0; k < 9; k++) p.fn!(c);
    expect(c.Q['Q0.1']).toBe(true);
    p.fn!(c);
    expect(c.Q['Q0.1']).toBe(false);
  });

  it('reports errors by line', () => {
    const p = compile('Q0.0 = I0.0\nI0.1 = TRUE\nQ0.1 = (I0.0');
    expect(p.fn).toBeNull();
    expect(p.errs).toEqual([
      'Line 2: start with an output or memory bit, like Q0.0 =',
      'Line 3: expected “)”',
    ]);
  });
});
