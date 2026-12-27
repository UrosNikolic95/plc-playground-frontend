import { Component, input, signal } from '@angular/core';
import { SaveData } from '../core/api.types';
import { DiagramWindowComponent } from './diagram-window.component';
import { PartDefsComponent } from './part-defs.component';

/**
 * The working area the engine draws into: parts toolbar, machine and cabinet,
 * side panel. Its content goes at the top of the mission card. Put it in a
 * page element with class "play", which is the engine's root.
 */
@Component({
  selector: 'app-workbench',
  imports: [PartDefsComponent, DiagramWindowComponent],
  templateUrl: './workbench.component.html',
  // The ported markup relies on the spaces between inline elements.
  preserveWhitespaces: true,
  host: { '[class.make]': "kind() === 'make'" },
})
export class WorkbenchComponent {
  /** The game itself, repairing a debugging mission, or making one. */
  readonly kind = input<'game' | 'repair' | 'make'>('game');
  /** Gives the build as it is now, for the wiring diagram. */
  readonly build = input<() => SaveData | undefined>();

  /** The build the open diagram window shows. */
  protected readonly diagram = signal<SaveData | null>(null);

  protected openDiagram() {
    this.diagram.set(this.build()?.() ?? null);
  }
}
