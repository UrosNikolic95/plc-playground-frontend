import { TestBed } from '@angular/core/testing';
import type { SaveData } from '../core/api.types';
import { GameApiService } from '../core/game-api.service';
import { WorkspaceWindowComponent } from './workspace-window.component';

// A tank and a start button; saved data must come out of the window unchanged.
const data: SaveData = {
  items: [
    { id: 1, t: 'pb', x: 100, y: 100 },
    { id: 2, t: 'tank', x: 300, y: 100, o: { lv: 50, out: 1 } },
  ],
  wires: [],
  prog: 'Q0.0 = I0.0\n',
  run: true,
};

const press = (el: Element, type = 'pointerdown') =>
  el.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0 }));

describe('Workspace window', () => {
  let root: HTMLElement;

  beforeEach(async () => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: GameApiService, useValue: { catalog: () => Promise.reject(new Error('offline')) } },
      ],
    });
    const f = TestBed.createComponent(WorkspaceWindowComponent);
    f.componentRef.setInput('workspace', { id: 'w', name: 'My line', passesChecks: true, data });
    f.detectChanges();
    root = f.nativeElement as HTMLElement;
    await vi.waitFor(() => expect(root.querySelectorAll('#world > [data-id]').length).toBe(2));
  });

  it('shows no editing controls and starts in operating mode', () => {
    expect(root.querySelector('dialog')!.classList).toContain('mode-op');
    const gone = '#bar, .tool, .seg, #wcols, #undo, #del, #clear, #restart, #prog, #dl, #mission, #props';
    expect(root.querySelector(gone)).toBeNull();
    expect(root.querySelector('.pt')).toBeNull();
  });

  it('operates a push button while it is held', () => {
    const pb = root.querySelector('[data-id="1"]')!;
    const rest = pb.querySelector('svg')!.innerHTML;
    press(pb);
    expect(pb.querySelector('svg')!.innerHTML).not.toBe(rest);
    press(pb, 'pointerup');
    expect(pb.querySelector('svg')!.innerHTML).toBe(rest);
  });

  it('describes a selected part but offers no settings and ignores Delete and undo', () => {
    const before = JSON.stringify(data);
    press(root.querySelector('[data-id="2"]')!);
    expect(root.querySelector('#infoTop')!.textContent).toContain('Tank with level');
    expect(root.querySelector('input, select, textarea')).toBeNull();
    for (const key of ['Delete', 'Backspace', 'ArrowLeft'])
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    expect(root.querySelectorAll('#world > [data-id]').length).toBe(2);
    expect(JSON.stringify(data)).toBe(before);
  });
});
