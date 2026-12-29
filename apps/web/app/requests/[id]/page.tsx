'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ParcelCard } from '@/components/ParcelCard';
import { ParcelDelivery } from '@/components/ParcelDelivery';
import { ApiError, api } from '@/lib/api';
import { useRequireAuth } from '@/lib/auth';
import { STATUS_TONE, day, money, unitCount, when } from '@/lib/format';
import { useThread } from '@/lib/useThread';

export default function RequestThreadPage() {
  const { id } = useParams<{ id: string }>();
  const { me, loading } = useRequireAuth();
  const queryClient = useQueryClient();
  const { messages, live, send } = useThread(id);
  const [draft, setDraft] = useState('');
  const bottom = useRef<HTMLDivElement>(null);

  const request = useQuery({
    queryKey: ['request', id],
    queryFn: () => api.requests.get(id),
    // The delivery code appears because of something the other person did.
    refetchInterval: (query) =>
      query.state.data?.parcel && query.state.data.status === 'IN_PROGRESS' ? 10_000 : false,
  });

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const act = useMutation({
    mutationFn: (action: 'accept' | 'decline' | 'start' | 'complete' | 'cancel') => {
      if (action === 'decline') return api.requests.decline(id);
      return api.requests[action](id);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['request', id] }),
  });

  if (loading || request.isPending) return <div className="skeleton" style={{ marginTop: 24 }} />;
  if (request.isError) return <div className="error">{(request.error as Error).message}</div>;

  const r = request.data;
  const b = r.breakdown;
  const parcel = r.parcel;
  const role = parcel
    ? r.iAmOwner ? 'you are carrying' : 'you are sending'
    : r.iAmOwner ? 'you are lending' : 'you are borrowing';
  // Once a parcel is accepted the traveller answers for it, so only they say
  // they have it. A traveller whose plans change must also be able to back out.
  const canStart = r.status === 'ACCEPTED' && (!parcel || r.iAmOwner);
  // A parcel is finished with a code instead: see ParcelDelivery.
  const canComplete = !parcel && (r.status === 'IN_PROGRESS' || r.status === 'ACCEPTED');
  const canCancel =
    (!r.iAmOwner && (r.status === 'SENT' || r.status === 'ACCEPTED')) ||
    (Boolean(parcel) && r.iAmOwner && r.status === 'ACCEPTED');

  return (
    <section className="stack" style={{ paddingTop: 'var(--s5)' }}>
      <div className="between">
        <Link href={`/l/${r.listingId}`}>
          <h1 style={{ margin: 0 }}>{r.listingTitle}</h1>
        </Link>
        <span className="badge" data-tone={STATUS_TONE[r.status]}>
          {r.status.replace('_', ' ')}
        </span>
      </div>

      <p className="muted">
        {day(r.startDate)}
        {r.endDate !== r.startDate ? ` → ${day(r.endDate)}` : ''} · {unitCount(r.units, r.unit)} · {role}
      </p>

      {parcel && <ParcelCard parcel={parcel} currency={b.currency} />}

      <div className="card stack" style={{ padding: 'var(--s4)' }}>
        <div className="between">
          <span>
            {money(b.rateMinor, b.currency)} × {b.units}
          </span>
          <span>{money(b.amountMinor, b.currency)}</span>
        </div>
        {!parcel && (
          <div className="between">
            <span className="muted">Refundable deposit</span>
            <span>{money(b.depositMinor, b.currency)}</span>
          </div>
        )}
        <div className="between">
          <span className="muted">{b.feeLabel}</span>
          <span>{money(b.feeMinor, b.currency)}</span>
        </div>
        <div className="between" style={{ borderTop: '1px solid var(--rule)', paddingTop: 8 }}>
          <strong>Total</strong>
          <strong className="price">{money(b.totalMinor, b.currency)}</strong>
        </div>
        <span className="muted">{b.settlementNote}</span>
      </div>

      {act.isError && <div className="error">{(act.error as ApiError).message}</div>}

      {parcel && r.iAmOwner && r.status === 'ACCEPTED' && (
        <div className="notice">
          Check it against the photo before you take it, and ask to see inside if you want to.
          {parcel.mode === 'FLIGHT' &&
            ' Airport security will ask whether you packed your own bag: say that you are carrying this for someone.'}{' '}
          If anything is off, cancel instead.
        </div>
      )}
      {parcel && !r.iAmOwner && r.status === 'ACCEPTED' && (
        <p className="muted">They confirm here once they have it and it matches your photo.</p>
      )}

      {parcel && r.status === 'IN_PROGRESS' && (
        <ParcelDelivery requestId={r.id} parcel={parcel} carrying={r.iAmOwner} />
      )}

      <div className="row">
        {r.iAmOwner && r.status === 'SENT' && (
          <>
            <button className="btn grow" onClick={() => act.mutate('accept')} disabled={act.isPending}>
              Accept
            </button>
            <button className="btn ghost grow" onClick={() => act.mutate('decline')} disabled={act.isPending}>
              Decline
            </button>
          </>
        )}
        {canStart && (
          <button className="btn grow" onClick={() => act.mutate('start')} disabled={act.isPending}>
            {parcel ? 'I have it, and it matches' : 'Handed over'}
          </button>
        )}
        {canComplete && (
          <button className="btn ghost grow" onClick={() => act.mutate('complete')} disabled={act.isPending}>
            Mark complete
          </button>
        )}
        {canCancel && (
          <button className="btn danger grow" onClick={() => act.mutate('cancel')} disabled={act.isPending}>
            Cancel
          </button>
        )}
      </div>

      <div className="between">
        <h2 style={{ margin: 0 }}>Thread</h2>
        <span className="muted">{live ? 'live' : 'reconnecting…'}</span>
      </div>

      <div className="stack" style={{ minHeight: 160 }}>
        {r.message && (
          <div className="bubble" data-mine={!r.iAmOwner}>
            {r.message}
          </div>
        )}
        {messages.map((message) => (
          <div key={message.id} className="bubble" data-mine={message.senderId === me?.id}>
            {message.body}
            <div className="tiny" style={{ opacity: 0.7 }}>
              {when(message.sentAt)}
            </div>
          </div>
        ))}
        <div ref={bottom} />
      </div>

      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          const body = draft.trim();
          if (!body) return;
          setDraft('');
          void send(body);
        }}
      >
        <input
          className="grow"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message your neighbour"
          style={{ padding: 11, border: '1px solid var(--rule)', borderRadius: 'var(--r-md)' }}
        />
        <button className="btn" type="submit" disabled={!draft.trim()}>
          Send
        </button>
      </form>

      <details>
        <summary className="muted">History</summary>
        <ul className="muted">
          {r.history.map((t, i) => (
            <li key={i}>
              {t.from ? `${t.from} → ` : ''}
              {t.to} · {when(t.at)}
              {t.reason ? ` · ${t.reason}` : ''}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
