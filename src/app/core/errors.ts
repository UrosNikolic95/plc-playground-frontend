import { HttpErrorResponse } from '@angular/common/http';

/** The backend's error body: Nest's default shape plus our optional code. */
export interface ApiError {
  message?: string | string[];
  code?: string;
  email?: string;
}

export function apiError(err: unknown): ApiError {
  return err instanceof HttpErrorResponse ? ((err.error as ApiError | null) ?? {}) : {};
}

export function messageOf(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Could not reach the server.';
    if (err.status === 429) return 'Too many attempts. Wait a few minutes and try again.';
    const m = apiError(err).message;
    if (Array.isArray(m)) return m.join('. ');
    if (m) return m;
  }
  return 'Something went wrong. Try again.';
}
