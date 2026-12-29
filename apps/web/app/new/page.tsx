'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiError, api, uploadPhoto } from '@/lib/api';
import { useRequireAuth } from '@/lib/auth';
import { KINDS, KIND_LABEL, MODES, MODE_LABEL, UNITS, day, kilos, money, toGrams, today } from '@/lib/format';
import type { ListingKind, TripMode, Unit } from '@/lib/types';

/** Three steps: kind → details → review and publish. */
export default function NewListingPage() {
  const router = useRouter();
  const { me, loading } = useRequireAuth();

  const [step, setStep] = useState(1);
  const [kind, setKind] = useState<ListingKind>('RENT_ITEM');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [unit, setUnit] = useState<Unit>('DAY');
  const [deposit, setDeposit] = useState('');
  const [buyPrice, setBuyPrice] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [homeVisit, setHomeVisit] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [travelDate, setTravelDate] = useState(today());
  const [mode, setMode] = useState<TripMode>('FLIGHT');
  const [flightNo, setFlightNo] = useState('');
  const [spare, setSpare] = useState('');

  const vocabulary = useQuery({ queryKey: ['tags'], queryFn: () => api.tags.all() });

  const toMinor = (value: string) => (value.trim() === '' ? null : Math.round(Number(value) * 100));
  const isSale = kind === 'SELL_ITEM';
  const isNeed = kind === 'OPEN_NEED';
  const isTrip = kind === 'PARCEL_CARRY';
  const spareGrams = toGrams(spare);
  // A trip names itself. The place names have to be in the title, because that
  // is what search reads.
  const heading = title.trim() || (isTrip ? `${from.trim()} to ${to.trim()}` : '');

  const publish = useMutation({
    mutationFn: async () => {
      const listing = await api.listings.create({
        kind,
        title: heading,
        description: description.trim() || null,
        priceMinor: isSale || isNeed ? null : toMinor(price),
        unit: isSale || isNeed || isTrip ? null : unit,
        depositMinor: isTrip ? 0 : (toMinor(deposit) ?? 0),
        buyPriceMinor: isSale ? toMinor(buyPrice) : null,
        lat: me?.lat ?? 52.4996,
        lon: me?.lon ?? 13.418,
        tags,
        homeVisit: isTrip ? false : homeVisit,
        trip: isTrip
          ? {
              travelDate,
              fromLabel: from.trim(),
              toLabel: to.trim(),
              mode,
              flightNo: mode === 'FLIGHT' ? flightNo.trim() : null,
              spareGrams,
            }
          : null,
      });

      if (file) {
        const objectKey = await uploadPhoto(file);
        await api.listings.attachPhoto(listing.id, objectKey);
      }
      return listing;
    },
    onSuccess: (listing) => router.push(`/l/${listing.id}`),
  });

  if (loading) return <div className="skeleton" style={{ marginTop: 24 }} />;

  const noLocation = !me?.lat;
  const tripReady =
    !isTrip ||
    (from.trim() !== '' &&
      to.trim() !== '' &&
      travelDate !== '' &&
      spareGrams !== null &&
      (mode !== 'FLIGHT' || flightNo.trim() !== ''));
  const canContinue =
    heading.length > 2 && tripReady && (isNeed || (isSale ? buyPrice !== '' : price !== ''));

  return (
    <section className="stack" style={{ paddingTop: 'var(--s5)' }}>
      <div className="between">
        <h1 style={{ margin: 0 }}>List something</h1>
        <span className="tiny">Step {step} of 3</span>
      </div>

      {noLocation && (
        <div className="error">
          Set your area on your profile first — a listing without a point cannot appear in anyone&apos;s feed.
        </div>
      )}

      {step === 1 && (
        <div className="stack">
          <p className="muted">What is it?</p>
          <div className="wrap">
            {KINDS.map((k) => (
              <button key={k} className="chip" data-active={kind === k} onClick={() => setKind(k)}>
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
          {isTrip && (
            <p className="muted">
              Going somewhere with room in your bag? Carry a neighbour&apos;s parcel to the airport,
              across town or to another city, or take someone&apos;s excess luggage on your flight.
            </p>
          )}
          <button className="btn block" onClick={() => setStep(2)}>
            Continue
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="stack">
          {isTrip && (
            <>
              <div className="row">
                <div className="field grow">
                  <label htmlFor="from">Leaving from</label>
                  <input id="from" maxLength={80} value={from} onChange={(e) => setFrom(e.target.value)} placeholder="Indiranagar" />
                </div>
                <div className="field grow">
                  <label htmlFor="to">Going to</label>
                  <input id="to" maxLength={80} value={to} onChange={(e) => setTo(e.target.value)} placeholder="Mumbai, or the airport" />
                </div>
              </div>
              <div className="row">
                <div className="field grow">
                  <label htmlFor="travel-date">Travel date</label>
                  <input id="travel-date" type="date" min={today()} value={travelDate} onChange={(e) => setTravelDate(e.target.value)} />
                </div>
                <div className="field grow">
                  <label htmlFor="mode">By</label>
                  <select id="mode" value={mode} onChange={(e) => setMode(e.target.value as TripMode)}>
                    {MODES.map((m) => (
                      <option key={m} value={m}>
                        {MODE_LABEL[m]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="row">
                {mode === 'FLIGHT' && (
                  <div className="field grow">
                    <label htmlFor="flight-no">Flight number</label>
                    <input id="flight-no" value={flightNo} onChange={(e) => setFlightNo(e.target.value)} placeholder="6E 2043" />
                  </div>
                )}
                <div className="field grow">
                  <label htmlFor="spare">Room to spare (kg)</label>
                  <input id="spare" inputMode="decimal" value={spare} onChange={(e) => setSpare(e.target.value)} placeholder="3" />
                </div>
              </div>
            </>
          )}

          <div className="field">
            <label htmlFor="title">{isTrip ? 'Title (optional)' : 'Title'}</label>
            <input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isTrip ? heading : 'Aluminium ladder, 3 m'}
            />
          </div>

          <div className="field">
            <label htmlFor="description">Description</label>
            <textarea
              id="description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isTrip
                  ? 'Cabin bag only. I can meet you the evening before.'
                  : 'Light enough to carry up a stairwell. Please bring it back dry.'
              }
            />
          </div>

          {!isNeed && !isSale && (
            <div className="row">
              <div className="field grow">
                <label htmlFor="price">{isTrip ? 'Rate per half kilo (₹, 0 for a favour)' : 'Rate (₹)'}</label>
                <input id="price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="150" />
              </div>
              {!isTrip && (
                <div className="field">
                  <label htmlFor="unit">Per</label>
                  <select id="unit" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u.toLowerCase()}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {isSale && (
            <div className="field">
              <label htmlFor="buy">Sale price (₹)</label>
              <input id="buy" inputMode="decimal" value={buyPrice} onChange={(e) => setBuyPrice(e.target.value)} placeholder="3000" />
            </div>
          )}

          {!isNeed && !isTrip && (
            <div className="field">
              <label htmlFor="deposit">Refundable deposit (₹, optional)</label>
              <input id="deposit" inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} placeholder="1000" />
            </div>
          )}

          {(kind === 'SKILL_FOR_HIRE' || kind === 'TRADE_SERVICE' || kind === 'TEACHING') && (
            <label className="card row" style={{ padding: 'var(--s4)', alignItems: 'flex-start', gap: 'var(--s3)' }}>
              <input
                type="checkbox"
                checked={homeVisit}
                onChange={(e) => setHomeVisit(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span className="stack" style={{ gap: 4 }}>
                <strong>This means coming to the customer&apos;s home</strong>
                <span className="muted">
                  We check ID and trade details before anyone can publish these, so neighbours know
                  who is arriving.
                </span>
              </span>
            </label>
          )}

          <div className="field">
            <label htmlFor="photo">Photo</label>
            <input id="photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <span className="muted">Uploads straight to the object store — the API only sees the key.</span>
          </div>

          <div className="stack">
            <span className="tiny">Tags — how people will find it</span>
            <div className="wrap">
              {(vocabulary.data ?? []).slice(0, 40).map((tag) => (
                <button
                  key={tag.slug}
                  className="chip"
                  data-active={tags.includes(tag.slug)}
                  onClick={() =>
                    setTags((prev) => (prev.includes(tag.slug) ? prev.filter((t) => t !== tag.slug) : [...prev, tag.slug]))
                  }
                >
                  {tag.label}
                </button>
              ))}
            </div>
          </div>

          <div className="row">
            <button className="btn ghost grow" onClick={() => setStep(1)}>
              Back
            </button>
            <button className="btn grow" onClick={() => setStep(3)} disabled={!canContinue}>
              Review
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="stack">
          <div className="card stack" style={{ padding: 'var(--s4)' }}>
            <span className="tiny">{KIND_LABEL[kind]}</span>
            <h2 style={{ margin: 0 }}>{heading}</h2>
            {isTrip && spareGrams !== null && (
              <span>
                {day(travelDate)} · {MODE_LABEL[mode]}
                {mode === 'FLIGHT' ? ` ${flightNo.trim().toUpperCase()}` : ''} · up to {kilos(spareGrams)}
              </span>
            )}
            {description && <p className="muted">{description}</p>}
            <div className="between">
              <span className="price">
                {isSale
                  ? money(toMinor(buyPrice))
                  : isNeed
                    ? 'Asking'
                    : `${money(toMinor(price))} / ${isTrip ? 'half kilo' : unit.toLowerCase()}`}
              </span>
              {!isTrip && toMinor(deposit) ? <span className="muted">+ {money(toMinor(deposit))} deposit</span> : null}
            </div>
            <div className="wrap">
              {tags.map((tag) => (
                <span key={tag} className="chip static">
                  {tag}
                </span>
              ))}
            </div>
            <span className="muted">{me?.areaLabel ?? 'Your area'}</span>
          </div>

          {publish.isError && <div className="error">{(publish.error as ApiError).message}</div>}

          <div className="row">
            <button className="btn ghost grow" onClick={() => setStep(2)}>
              Back
            </button>
            <button className="btn grow" onClick={() => publish.mutate()} disabled={publish.isPending || noLocation}>
              {publish.isPending ? 'Publishing…' : 'Publish'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
