'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ApiError, api, uploadPhoto } from '@/lib/api';
import { day, kilos, money, toGrams } from '@/lib/format';
import type { Listing, ParcelPurpose, Trip } from '@/lib/types';

/**
 * Asking a traveller to carry something. The parcel counterpart of
 * BookingSheet: a weight instead of a day and a count, and a declaration the
 * traveller gets to read before they answer.
 *
 * The button stays off until there is a photo of it wrapped, but that is only a
 * courtesy. The server refuses a parcel without one.
 */
export function ParcelSheet({ listing, trip, onClose }: { listing: Listing; trip: Trip; onClose: () => void }) {
  const router = useRouter();
  const isFlight = trip.mode === 'FLIGHT';

  const [purpose, setPurpose] = useState<ParcelPurpose>('PARCEL');
  const [weight, setWeight] = useState('0.5');
  const [contents, setContents] = useState('');
  const [value, setValue] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [flightNo, setFlightNo] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [message, setMessage] = useState('');
  const [declared, setDeclared] = useState(false);

  const excess = purpose === 'EXCESS_LUGGAGE';
  const grams = toGrams(weight);

  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  // Asked fresh: a check approved since they signed in must not read as missing.
  const mine = useQuery({ queryKey: ['my-id-check'], queryFn: api.me.get, staleTime: 0 });
  const needsIdCheck = mine.data !== undefined && !mine.data.idChecked;

  const quote = useQuery({
    queryKey: ['parcel-quote', listing.id, grams],
    queryFn: () => api.requests.quoteParcel(listing.id, grams!),
    enabled: grams !== null,
    retry: false,
  });

  const send = useMutation({
    mutationFn: async () => {
      const wrappedPhotoKey = await uploadPhoto(photo!);
      return api.requests.createParcel({
        listingId: listing.id,
        purpose,
        contents: contents.trim(),
        weightGrams: grams!,
        declaredValueMinor: Math.round(Number(value) * 100),
        wrappedPhotoKey,
        nothingProhibited: declared,
        flightNo: excess ? flightNo.trim() : null,
        receiverName: excess ? null : receiverName.trim(),
        receiverPhone: excess ? null : receiverPhone.replace(/[\s-]/g, ''),
        message: message.trim() || undefined,
      });
    },
    onSuccess: (request) => router.push(`/requests/${request.id}`),
  });

  const missing = needsIdCheck
    ? 'Get your ID checked first'
    : grams === null
      ? 'Enter the weight'
      : contents.trim() === ''
        ? 'Say what is inside'
        : value.trim() === '' || !(Number(value) >= 0)
          ? 'Give its value'
          : photo === null
            ? 'Add a photo of it wrapped'
            : excess && flightNo.trim() === ''
              ? 'Add your flight number'
              : !excess && (receiverName.trim() === '' || receiverPhone.trim() === '')
                ? 'Say who will collect it'
                : !declared
                  ? 'Confirm what is inside'
                  : null;

  return (
    <>
      <div className="scrim-bg" onClick={onClose} role="presentation" />
      <div className="sheet stack" role="dialog" aria-label={`Send something with ${listing.title}`}>
        <div className="between">
          <h2 style={{ margin: 0 }}>
            {trip.fromLabel} → {trip.toLabel}
          </h2>
          <button className="chip" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          {day(trip.travelDate)}
          {trip.flightNo ? ` · ${trip.flightNo}` : ''}
        </p>

        {needsIdCheck && (
          <div className="notice">
            We check ID before anyone sends a parcel, because somebody else will be carrying it. A person
            looks at it, so it is not instant. <Link href="/me/verification">Get your ID checked</Link>
          </div>
        )}

        {isFlight && (
          <div className="wrap" role="group" aria-label="What are you sending">
            <button className="chip" data-active={!excess} onClick={() => setPurpose('PARCEL')}>
              A parcel
            </button>
            <button className="chip" data-active={excess} onClick={() => setPurpose('EXCESS_LUGGAGE')}>
              My excess luggage
            </button>
          </div>
        )}
        {excess && (
          <p className="muted" style={{ margin: 0 }}>
            For when your own bag is over the limit. You hand it over at the airport and take it back
            at arrivals, so you both have to be on the same flight.
          </p>
        )}

        <div className="row">
          <div className="field grow">
            <label htmlFor="weight">Weight (kg)</label>
            <input id="weight" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
          </div>
          <div className="field grow">
            <label htmlFor="value">Value (₹)</label>
            <input id="value" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="1500" />
          </div>
        </div>
        <span className="muted">Priced per half kilo, rounded up.</span>

        <div className="field">
          <label htmlFor="contents">Exactly what is inside</label>
          <textarea
            id="contents"
            rows={2}
            maxLength={300}
            value={contents}
            onChange={(e) => setContents(e.target.value)}
            placeholder={excess ? 'One pair of shoes, two shirts' : 'Two paperback books and a birthday card'}
          />
        </div>

        <div className="field">
          <label htmlFor="wrapped">Photo of it wrapped</label>
          <input
            id="wrapped"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
          />
          {preview ? (
            <img
              src={preview}
              alt="The wrapped parcel"
              style={{ maxHeight: 180, objectFit: 'contain', alignSelf: 'flex-start', borderRadius: 'var(--r-md)' }}
            />
          ) : (
            <span className="muted">
              Wrap it first. They see this before they answer, and check the parcel against it when
              you hand it over.
            </span>
          )}
        </div>

        {excess ? (
          <div className="field">
            <label htmlFor="flight">Your flight number</label>
            <input id="flight" value={flightNo} onChange={(e) => setFlightNo(e.target.value)} placeholder="6E 2043" />
          </div>
        ) : (
          <div className="row">
            <div className="field grow">
              <label htmlFor="receiver">Who collects it</label>
              <input id="receiver" value={receiverName} onChange={(e) => setReceiverName(e.target.value)} />
            </div>
            <div className="field grow">
              <label htmlFor="receiver-phone">Their phone</label>
              <input
                id="receiver-phone"
                type="tel"
                value={receiverPhone}
                onChange={(e) => setReceiverPhone(e.target.value)}
                placeholder="+91 98000 00000"
              />
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="message">Message (optional)</label>
          <textarea
            id="message"
            rows={2}
            maxLength={500}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Hi, I can bring it to you the evening before."
          />
        </div>

        <label className="card row" style={{ padding: 'var(--s4)', alignItems: 'flex-start', gap: 'var(--s3)' }}>
          <input
            type="checkbox"
            checked={declared}
            onChange={(e) => setDeclared(e.target.checked)}
            style={{ marginTop: 3 }}
          />
          <span className="stack" style={{ gap: 4 }}>
            <strong>That is everything in it, and none of it is prohibited</strong>
            <span className="muted">
              No drugs, weapons, cash, or anything flammable{isFlight ? ' or barred by the airline' : ''}.
              They may ask you to open it before they take it. This is kept with the request.
            </span>
          </span>
        </label>

        {quote.data && (
          <div className="card stack" style={{ padding: 'var(--s4)' }}>
            <div className="between">
              <span>
                {money(quote.data.rateMinor, quote.data.currency)} × {quote.data.units} half kilo
                {quote.data.units > 1 ? 's' : ''}
              </span>
              <span>{money(quote.data.amountMinor, quote.data.currency)}</span>
            </div>
            <div className="between">
              <span className="muted">{quote.data.feeLabel}</span>
              <span>{money(quote.data.feeMinor, quote.data.currency)}</span>
            </div>
            <div className="between" style={{ borderTop: '1px solid var(--rule)', paddingTop: 8 }}>
              <strong>Total for {grams === null ? '' : kilos(grams)}</strong>
              <strong className="price">{money(quote.data.totalMinor, quote.data.currency)}</strong>
            </div>
            <span className="muted">{quote.data.settlementNote}</span>
          </div>
        )}

        {quote.isError && <div className="error">{(quote.error as ApiError).message}</div>}
        {send.isError && <div className="error">{(send.error as ApiError).message}</div>}

        <button
          className="btn block"
          onClick={() => send.mutate()}
          disabled={send.isPending || missing !== null || quote.isError}
        >
          {send.isPending ? 'Sending…' : (missing ?? 'Ask them to carry it')}
        </button>
      </div>
    </>
  );
}
