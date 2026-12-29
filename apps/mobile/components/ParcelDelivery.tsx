import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { ApiError, api } from '@/lib/api';
import { space } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';
import type { Parcel } from '@/lib/types';

/**
 * The end of a delivery takes both people, as on web. The traveller says it
 * arrived, the sender gets a code, and the traveller is paid once they enter it.
 */
export function ParcelDelivery({ requestId, parcel: p, carrying }: { requestId: string; parcel: Parcel; carrying: boolean }) {
  const { s, colors } = useTheme();
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  // Settled, not success: a wrong code changes the request too, once it locks.
  const onSettled = () => {
    void queryClient.invalidateQueries({ queryKey: ['request', requestId] });
    void queryClient.invalidateQueries({ queryKey: ['requests'] });
  };
  const ask = useMutation({ mutationFn: () => api.requests.deliveryCode(requestId), onSettled });
  const finish = useMutation({ mutationFn: () => api.requests.complete(requestId, code), onSettled });
  const problem =
    carrying && p.deliveryCodeLocked
      ? 'Too many wrong codes. Ask the sender to make a new one.'
      : ((finish.error ?? ask.error) as ApiError | null)?.message;

  const error = problem ? (
    <View style={s.error}>
      <Text style={s.errorText}>{problem}</Text>
    </View>
  ) : null;

  if (!carrying) {
    if (!p.deliveryClaimedAt) {
      return <Text style={s.muted}>When they say it is delivered, you get a code here to give them.</Text>;
    }
    return (
      <View style={[s.notice, { gap: space[2] }]}>
        <Text style={s.h3}>They say it is delivered</Text>
        <Text style={s.body}>
          {p.receiverName ? `Check with ${p.receiverName} first. ` : 'Check that you have it back first. '}
          Then give the traveller this code. They are paid once they enter it, so do not share it before.
        </Text>
        <Text style={[s.h2, { fontSize: 32, letterSpacing: 6 }]}>{p.deliveryCode}</Text>
        {p.deliveryCodeLocked ? (
          <Text style={s.body}>A wrong code was entered too many times. Make a new one.</Text>
        ) : null}
        {error}
        <Pressable
          style={[s.btn, s.btnGhost, ask.isPending && s.disabled]}
          disabled={ask.isPending}
          onPress={() => ask.mutate()}
        >
          <Text style={s.btnTextGhost}>Make a new code</Text>
        </Pressable>
      </View>
    );
  }

  if (!p.deliveryClaimedAt) {
    return (
      <View style={{ gap: space[2] }}>
        {error}
        <Pressable style={[s.btn, ask.isPending && s.disabled]} disabled={ask.isPending} onPress={() => ask.mutate()}>
          <Text style={s.btnText}>I have delivered it</Text>
        </Pressable>
        <Text style={s.muted}>The sender gets a code. Enter it here to finish and be paid.</Text>
      </View>
    );
  }

  const off = finish.isPending || code.length !== 6 || p.deliveryCodeLocked;
  return (
    <View style={{ gap: space[2] }}>
      <Text style={s.tiny}>Code from the sender</Text>
      <TextInput
        style={s.input}
        value={code}
        onChangeText={(text) => setCode(text.replace(/\D/g, ''))}
        keyboardType="number-pad"
        maxLength={6}
        placeholder="6 digits"
        placeholderTextColor={colors.muted}
      />
      {error}
      <Pressable style={[s.btn, off && s.disabled]} disabled={off} onPress={() => finish.mutate()}>
        <Text style={s.btnText}>Finish delivery</Text>
      </Pressable>
    </View>
  );
}
