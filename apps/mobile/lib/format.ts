import type { ListingKind, RequestStatus, TripMode, Unit } from './types';

/**
 * Money arrives as integer minor units (paise) and is only ever divided for display.
 *
 * `en-IN` rather than a Western locale because Indian digit grouping is different:
 * one lakh is ₹1,00,000, which `en-IE` would render as ₹100,000.
 */
export function money(minor: number | null | undefined, currency = 'INR'): string {
  if (minor === null || minor === undefined) return '—';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(minor / 100);
}

export function rate(minor: number | null, unit: Unit | string | null, currency = 'INR'): string {
  if (minor === null) return '—';
  const per: Record<string, string> = {
    HOUR: '/hour',
    DAY: '/day',
    WEEK: '/week',
    SESSION: '/session',
    ITEM: '',
    HALF_KG: '/½ kg',
  };
  return `${money(minor, currency)}${unit ? (per[unit] ?? '') : ''}`;
}

export function distance(km: number | null | undefined): string {
  if (km === null || km === undefined) return '';
  return km < 1 ? `${Math.round(km * 1000)} m away` : `${km.toFixed(1)} km away`;
}

export const KIND_LABEL: Record<ListingKind, string> = {
  RENT_ITEM: 'To rent',
  SELL_ITEM: 'For sale',
  TRADE_SERVICE: 'Trade',
  SKILL_FOR_HIRE: 'For hire',
  TEACHING: 'Teaching',
  SPACE_OR_VEHICLE: 'Space',
  OPEN_NEED: 'Wanted',
  PARCEL_CARRY: 'Parcels',
};

export const KINDS = Object.keys(KIND_LABEL) as ListingKind[];

/** What a lister may pick. HALF_KG is missing on purpose: the server sets it on a trip. */
export const UNITS: Unit[] = ['HOUR', 'DAY', 'WEEK', 'SESSION', 'ITEM'];

export const STATUS_TONE: Record<RequestStatus, 'live' | 'paused' | 'warn'> = {
  SENT: 'paused',
  ACCEPTED: 'live',
  IN_PROGRESS: 'live',
  COMPLETED: 'live',
  DECLINED: 'warn',
  CANCELLED: 'warn',
  EXPIRED: 'warn',
};

/** "3 days", but "3 × ½ kg": a weight does not take a plural. */
export function unitCount(units: number, unit: string): string {
  if (unit === 'HALF_KG') return `${units} × ½ kg`;
  return `${units} ${unit.toLowerCase()}${units > 1 ? 's' : ''}`;
}

/** A weight for reading: 500 is "0.5 kg". */
export function kilos(grams: number): string {
  return `${grams / 1000} kg`;
}

/** What someone typed as kilos, in grams. Null when it is not a weight. */
export function toGrams(kg: string): number | null {
  const grams = Math.round(Number(kg.replace(',', '.')) * 1000);
  return kg.trim() !== '' && Number.isFinite(grams) && grams > 0 ? grams : null;
}

export const MODE_LABEL: Record<TripMode, string> = {
  FLIGHT: 'Flight',
  TRAIN: 'Train',
  BUS: 'Bus',
  CAR: 'Car',
  TWO_WHEELER: 'Two-wheeler',
  OTHER: 'Other',
};

export const MODES = Object.keys(MODE_LABEL) as TripMode[];

/** Today where the member is. toISOString would still say yesterday in India until 05:30. */
export function today(): string {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function when(iso: string): string {
  const date = new Date(iso);
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`;
  return date.toLocaleDateString();
}

export function day(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function initials(name: string | null | undefined): string {
  if (!name) return '··';
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
