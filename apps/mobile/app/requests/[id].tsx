import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ParcelCard } from '@/components/ParcelCard';
import { ParcelDelivery } from '@/components/ParcelDelivery';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { day, money, unitCount, when } from '@/lib/format';
import { space } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';
import { useThread } from '@/lib/useThread';

type Action = 'accept' | 'decline' | 'start' | 'complete' | 'cancel';

export default function RequestScreen() {
  const { s, colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useAuth();
  const queryClient = useQueryClient();
  const { messages, live, send } = useThread(id);
  const [draft, setDraft] = useState('');

  const request = useQuery({
    queryKey: ['request', id],
    queryFn: () => api.requests.get(id),
    // The delivery code appears because of something the other person did.
    refetchInterval: (query) =>
      query.state.data?.parcel && query.state.data.status === 'IN_PROGRESS' ? 10_000 : false,
  });

  const act = useMutation({
    mutationFn: (action: Action) => api.requests[action](id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['request', id] });
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
    },
  });
  // One transition at a time: a second tap while the first is in flight would
  // only come back as illegal_transition.
  const busy = act.isPending;

  if (request.isPending) return <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />;
  if (request.isError) {
    return (
      <View style={[s.screen, s.content]}>
        <View style={s.error}>
          <Text style={s.errorText}>{(request.error as Error).message}</Text>
        </View>
      </View>
    );
  }

  const r = request.data;
  const b = r.breakdown;
  const parcel = r.parcel;
  const role = parcel
    ? r.iAmOwner ? 'you are carrying' : 'you are sending'
    : r.iAmOwner ? 'you are lending' : 'you are borrowing';
  // As on web: only the traveller says they have a parcel, and they can back
  // out up to that moment.
  const canStart = r.status === 'ACCEPTED' && (!parcel || r.iAmOwner);
  // A parcel is finished with a code instead: see ParcelDelivery.
  const canComplete = !parcel && (r.status === 'IN_PROGRESS' || r.status === 'ACCEPTED');
  const canCancel =
    (!r.iAmOwner && (r.status === 'SENT' || r.status === 'ACCEPTED')) ||
    (Boolean(parcel) && r.iAmOwner && r.status === 'ACCEPTED');

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.between}>
          <Text style={s.h2}>{r.listingTitle}</Text>
          <View style={s.badge}>
            <Text style={s.badgeText}>{r.status.replace('_', ' ')}</Text>
          </View>
        </View>

        <Text style={s.muted}>
          {day(r.startDate)}
          {r.endDate !== r.startDate ? ` → ${day(r.endDate)}` : ''} · {unitCount(r.units, r.unit)} · {role}
        </Text>

        {parcel ? <ParcelCard parcel={parcel} currency={b.currency} /> : null}

        <View style={[s.card, s.cardBody]}>
          <View style={s.between}>
            <Text style={s.body}>
              {money(b.rateMinor, b.currency)} × {b.units}
            </Text>
            <Text style={s.body}>{money(b.amountMinor, b.currency)}</Text>
          </View>
          {!parcel ? (
            <View style={s.between}>
              <Text style={s.muted}>Refundable deposit</Text>
              <Text style={s.body}>{money(b.depositMinor, b.currency)}</Text>
            </View>
          ) : null}
          <View style={s.between}>
            <Text style={s.muted}>{b.feeLabel}</Text>
            <Text style={s.body}>{money(b.feeMinor, b.currency)}</Text>
          </View>
          <View style={[s.between, { borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: 8 }]}>
            <Text style={s.h3}>Total</Text>
            <Text style={s.price}>{money(b.totalMinor, b.currency)}</Text>
          </View>
          <Text style={s.muted}>{b.settlementNote}</Text>
        </View>

        {act.isError ? (
          <View style={s.error}>
            <Text style={s.errorText}>{(act.error as ApiError).message}</Text>
          </View>
        ) : null}

        {parcel && r.iAmOwner && r.status === 'ACCEPTED' ? (
          <View style={s.notice}>
            <Text style={s.body}>
              Check it against the photo before you take it, and ask to see inside if you want to.
              {parcel.mode === 'FLIGHT'
                ? ' Airport security will ask whether you packed your own bag: say that you are carrying this for someone.'
                : ''}{' '}
              If anything is off, cancel instead.
            </Text>
          </View>
        ) : null}
        {parcel && !r.iAmOwner && r.status === 'ACCEPTED' ? (
          <Text style={s.muted}>They confirm here once they have it and it matches your photo.</Text>
        ) : null}

        {parcel && r.status === 'IN_PROGRESS' ? (
          <ParcelDelivery requestId={r.id} parcel={parcel} carrying={r.iAmOwner} />
        ) : null}

        <View style={s.row}>
          {r.iAmOwner && r.status === 'SENT' ? (
            <>
              <Pressable style={[s.btn, s.grow, busy && s.disabled]} disabled={busy} onPress={() => act.mutate('accept')}>
                <Text style={s.btnText}>Accept</Text>
              </Pressable>
              <Pressable
                style={[s.btn, s.btnGhost, s.grow, busy && s.disabled]}
                disabled={busy}
                onPress={() => act.mutate('decline')}
              >
                <Text style={s.btnTextGhost}>Decline</Text>
              </Pressable>
            </>
          ) : null}
          {canStart ? (
            <Pressable style={[s.btn, s.grow, busy && s.disabled]} disabled={busy} onPress={() => act.mutate('start')}>
              <Text style={s.btnText}>{parcel ? 'I have it, and it matches' : 'Handed over'}</Text>
            </Pressable>
          ) : null}
          {canComplete ? (
            <Pressable
              style={[s.btn, s.btnGhost, s.grow, busy && s.disabled]}
              disabled={busy}
              onPress={() => act.mutate('complete')}
            >
              <Text style={s.btnTextGhost}>Complete</Text>
            </Pressable>
          ) : null}
        </View>

        {/* The requester can back out until the thing is handed over, as on web. */}
        {canCancel ? (
          <Pressable style={[s.btn, s.btnGhost, busy && s.disabled]} disabled={busy} onPress={() => act.mutate('cancel')}>
            <Text style={s.btnTextDanger}>Cancel request</Text>
          </Pressable>
        ) : null}

        <View style={s.between}>
          <Text style={s.h3}>Thread</Text>
          <Text style={s.muted}>{live ? 'live' : 'reconnecting…'}</Text>
        </View>

        <View style={{ gap: space[2] }}>
          {r.message ? (
            <View style={[s.bubble, !r.iAmOwner && s.bubbleMine]}>
              <Text style={{ color: !r.iAmOwner ? '#fff' : colors.ink }}>{r.message}</Text>
            </View>
          ) : null}
          {messages.map((message) => {
            const mine = message.senderId === me?.id;
            return (
              <View key={message.id} style={[s.bubble, mine && s.bubbleMine]}>
                <Text style={{ color: mine ? '#fff' : colors.ink }}>{message.body}</Text>
                <Text style={{ fontSize: 10, color: mine ? 'rgba(255,255,255,0.75)' : colors.muted }}>
                  {when(message.sentAt)}
                </Text>
              </View>
            );
          })}
        </View>
      </ScrollView>

      <View style={[s.row, { padding: space[3], borderTopWidth: 1, borderTopColor: colors.rule }]}>
        <TextInput
          style={[s.input, s.grow]}
          value={draft}
          onChangeText={setDraft}
          placeholder="Message your neighbour"
          placeholderTextColor={colors.muted}
        />
        <Pressable
          style={[s.btn, { paddingHorizontal: 18 }, !draft.trim() && s.disabled]}
          disabled={!draft.trim()}
          onPress={() => {
            const body = draft.trim();
            setDraft('');
            void send(body);
          }}
        >
          <Text style={s.btnText}>Send</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
