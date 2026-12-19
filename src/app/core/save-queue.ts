import { SaveData } from './api.types';

export type SaveState = 'saved' | 'pending' | 'saving' | 'error';

export interface SaveQueueApi {
  putSave(missionId: string, data: SaveData): Promise<unknown>;
  deleteSave(missionId: string): Promise<unknown>;
}

/**
 * Debounces the engine's frequent saves and sends them one at a time, in
 * order, skipping any that did not change since the last one sent.
 */
export class SaveQueue {
  private pending = new Map<string, SaveData>();
  private sent = new Map<string, string>();
  private chain: Promise<unknown> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly api: SaveQueueApi,
    private readonly onState: (s: SaveState) => void,
    private readonly delayMs = 1000,
  ) {}

  /** Seeds what the server already holds so an unchanged load is not re-sent. */
  known(missionId: string, data: SaveData) {
    this.sent.set(missionId, JSON.stringify(data));
  }

  put(missionId: string, data: SaveData) {
    const json = JSON.stringify(data);
    if (this.sent.get(missionId) === json) {
      this.pending.delete(missionId);
      return;
    }
    this.pending.set(missionId, JSON.parse(json) as SaveData);
    this.onState('pending');
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.delayMs);
  }

  reset(missionId: string) {
    this.pending.delete(missionId);
    this.sent.delete(missionId);
    this.enqueue(() => this.api.deleteSave(missionId));
  }

  /** Drops a key that no longer exists on the server (a deleted workspace). */
  forget(key: string) {
    this.pending.delete(key);
    this.sent.delete(key);
  }

  /** Sends everything pending now; resolves when the server has it. */
  flush(): Promise<unknown> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    for (const [mid, data] of this.pending) {
      const json = JSON.stringify(data);
      this.enqueue(async () => {
        if (this.sent.get(mid) === json) return;
        await this.api.putSave(mid, data);
        this.sent.set(mid, json);
      });
    }
    this.pending.clear();
    return this.chain;
  }

  /** What would still be lost if the page closed now. */
  unsent(): [string, SaveData][] {
    return [...this.pending];
  }

  dispose() {
    if (this.timer) clearTimeout(this.timer);
  }

  private enqueue(job: () => Promise<unknown>) {
    this.onState('saving');
    const run = this.chain.then(job, job);
    this.chain = run.then(
      () => {
        if (this.chain === tail && !this.pending.size) this.onState('saved');
      },
      () => this.onState('error'),
    );
    const tail = this.chain;
  }
}
