import { SuggestionStatus } from '../core/api.types';

/** Statuses in the order the developer moves a suggestion through them. */
export const STATUSES: { id: SuggestionStatus; label: string }[] = [
  { id: 'new', label: 'New' },
  { id: 'planned', label: 'Planned' },
  { id: 'done', label: 'Done' },
  { id: 'declined', label: 'Declined' },
];

export const statusLabel = (s: SuggestionStatus) => STATUSES.find((x) => x.id === s)?.label ?? s;

export const SUGGESTION_MIN = 5;
export const SUGGESTION_MAX = 2000;

/** Date and time in the reader's locale, e.g. "20 Dec 2026, 18:05". */
export const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
