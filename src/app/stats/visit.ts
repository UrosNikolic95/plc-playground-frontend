import { inject } from '@angular/core';
import { GameApiService } from '../core/game-api.service';

const VISIT_KEY = 'plc-playground-visit';

/** Reports a visit once per browser session, so reloading does not count again. */
export function reportVisit() {
  const api = inject(GameApiService);
  try {
    if (sessionStorage.getItem(VISIT_KEY)) return;
    sessionStorage.setItem(VISIT_KEY, '1');
  } catch {
    return; // Storage unavailable: every reload would count, so none does.
  }
  // Statistics must never get in the player's way.
  api.recordVisit().catch(() => undefined);
}
