import { kilos, money } from '@/lib/format';
import type { Parcel } from '@/lib/types';

/** What was declared, shown the same way to both sides. */
export function ParcelCard({ parcel: p, currency }: { parcel: Parcel; currency: string }) {
  return (
    <div className="card stack" style={{ padding: 'var(--s4)' }}>
      <div className="between">
        <strong>{p.purpose === 'EXCESS_LUGGAGE' ? 'Excess luggage' : 'Parcel'}</strong>
        <strong>{kilos(p.weightGrams)}</strong>
      </div>
      <span className="muted">
        {p.fromLabel} → {p.toLabel}
        {p.flightNo ? ` · ${p.flightNo}` : ''}
      </span>

      <a href={p.wrappedPhotoUrl} target="_blank" rel="noreferrer">
        <img
          src={p.wrappedPhotoUrl}
          alt="The parcel, wrapped, as the sender photographed it"
          style={{ width: '100%', maxHeight: 320, objectFit: 'contain', background: 'var(--raised)', borderRadius: 'var(--r-md)' }}
        />
      </a>

      <div className="stack" style={{ gap: 4 }}>
        <span className="eyebrow">Declared contents</span>
        <span>{p.contents}</span>
        <span className="muted">Worth {money(p.declaredValueMinor, currency)}, according to the sender</span>
      </div>

      {p.receiverName && (
        <div className="stack" style={{ gap: 4 }}>
          <span className="eyebrow">Collected by</span>
          <span>
            {p.receiverName} · <a href={`tel:${p.receiverPhone}`}>{p.receiverPhone}</a>
          </span>
        </div>
      )}
      {p.purpose === 'EXCESS_LUGGAGE' && (
        <span className="muted">The sender takes it back at arrivals.</span>
      )}
    </div>
  );
}
