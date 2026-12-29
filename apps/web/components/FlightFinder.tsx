'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ListingTile } from '@/components/ListingTile';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { today } from '@/lib/format';

/**
 * For someone at the check-in desk whose bag is over the limit. It ignores the
 * radius, because the person who can help is on their flight and posted from
 * wherever they live.
 */
export function FlightFinder() {
  const { signedIn, requireSignIn } = useAuth();
  const [flightNo, setFlightNo] = useState('');
  const [date, setDate] = useState(today());
  const [asked, setAsked] = useState<{ flightNo: string; date: string } | null>(null);

  const found = useQuery({
    queryKey: ['on-flight', asked],
    queryFn: () => api.listings.onFlight(asked!.flightNo, asked!.date),
    enabled: asked !== null,
    retry: false,
  });

  return (
    <div className="card stack" style={{ padding: 'var(--s4)' }}>
      <strong>Bag over the airline&apos;s limit?</strong>
      <span className="muted">Find someone on your flight with room to spare, even for half a kilo.</span>

      <form
        className="row"
        style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!signedIn) return requireSignIn('/');
          setAsked({ flightNo: flightNo.trim(), date });
        }}
      >
        <div className="field grow">
          <label htmlFor="finder-flight">Flight number</label>
          <input id="finder-flight" value={flightNo} onChange={(e) => setFlightNo(e.target.value)} placeholder="6E 2043" />
        </div>
        <div className="field grow">
          <label htmlFor="finder-date">Date</label>
          <input id="finder-date" type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <button className="btn" type="submit" disabled={flightNo.trim() === '' || date === '' || found.isFetching}>
          {found.isFetching ? 'Looking…' : signedIn ? 'Find' : 'Sign in to find'}
        </button>
      </form>

      {found.isError && <div className="error">{(found.error as ApiError).message}</div>}
      {found.data?.length === 0 && (
        <span className="muted">Nobody on that flight has offered room yet.</span>
      )}
      {found.data && found.data.length > 0 && (
        <div className="mosaic">
          {found.data.map((listing) => (
            <ListingTile key={listing.id} listing={listing} size="wide" />
          ))}
        </div>
      )}
    </div>
  );
}
