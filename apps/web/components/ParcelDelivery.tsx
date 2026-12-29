import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError, api } from '@/lib/api';
import type { Parcel } from '@/lib/types';

/**
 * The end of a delivery takes both people. The traveller says it arrived, the
 * sender gets a code, and the traveller is paid once they enter it.
 */
export function ParcelDelivery({ requestId, parcel: p, carrying }: { requestId: string; parcel: Parcel; carrying: boolean }) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  // Settled, not success: a wrong code changes the request too, once it locks.
  const onSettled = () => queryClient.invalidateQueries({ queryKey: ['request', requestId] });
  const ask = useMutation({ mutationFn: () => api.requests.deliveryCode(requestId), onSettled });
  const finish = useMutation({ mutationFn: () => api.requests.complete(requestId, code), onSettled });
  const error = (finish.error ?? ask.error) as ApiError | null;

  if (!carrying) {
    if (!p.deliveryClaimedAt) {
      return <p className="muted">When they say it is delivered, you get a code here to give them.</p>;
    }
    return (
      <div className="notice stack">
        <strong>They say it is delivered</strong>
        <span>
          {p.receiverName ? `Check with ${p.receiverName} first. ` : 'Check that you have it back first. '}
          Then give the traveller this code. They are paid once they enter it, so do not share it before.
        </span>
        <strong style={{ fontSize: '2rem', letterSpacing: '0.2em' }}>{p.deliveryCode}</strong>
        {p.deliveryCodeLocked && <span>A wrong code was entered too many times. Make a new one.</span>}
        {error && <div className="error">{error.message}</div>}
        <button className="btn ghost" onClick={() => ask.mutate()} disabled={ask.isPending}>
          Make a new code
        </button>
      </div>
    );
  }

  if (!p.deliveryClaimedAt) {
    return (
      <div className="stack">
        {error && <div className="error">{error.message}</div>}
        <button className="btn block" onClick={() => ask.mutate()} disabled={ask.isPending}>
          I have delivered it
        </button>
        <p className="muted">The sender gets a code. Enter it here to finish and be paid.</p>
      </div>
    );
  }

  return (
    <form
      className="card stack"
      style={{ padding: 'var(--s4)' }}
      onSubmit={(e) => {
        e.preventDefault();
        finish.mutate();
      }}
    >
      <div className="field">
        <label htmlFor="delivery-code">Code from the sender</label>
        <input
          id="delivery-code"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          placeholder="6 digits"
        />
      </div>
      {p.deliveryCodeLocked ? (
        <div className="error">Too many wrong codes. Ask the sender to make a new one.</div>
      ) : (
        error && <div className="error">{error.message}</div>
      )}
      <button className="btn block" type="submit" disabled={finish.isPending || code.length !== 6 || p.deliveryCodeLocked}>
        Finish delivery
      </button>
    </form>
  );
}
