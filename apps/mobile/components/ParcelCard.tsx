import { Image, Linking, Pressable, Text, View } from 'react-native';
import { kilos, money } from '@/lib/format';
import { useTheme } from '@/lib/useTheme';
import type { Parcel } from '@/lib/types';

/** What was declared, shown the same way to both sides. */
export function ParcelCard({ parcel: p, currency }: { parcel: Parcel; currency: string }) {
  const { s } = useTheme();
  return (
    <View style={s.card}>
      <Image
        source={{ uri: p.wrappedPhotoUrl }}
        style={s.thumb}
        resizeMode="contain"
        accessibilityLabel="The parcel, wrapped, as the sender photographed it"
      />
      <View style={s.cardBody}>
        <View style={s.between}>
          <Text style={s.h3}>{p.purpose === 'EXCESS_LUGGAGE' ? 'Excess luggage' : 'Parcel'}</Text>
          <Text style={s.h3}>{kilos(p.weightGrams)}</Text>
        </View>
        <Text style={s.muted}>
          {p.fromLabel} → {p.toLabel}
          {p.flightNo ? ` · ${p.flightNo}` : ''}
        </Text>

        <Text style={s.tiny}>Declared contents</Text>
        <Text style={s.body}>{p.contents}</Text>
        <Text style={s.muted}>Worth {money(p.declaredValueMinor, currency)}, according to the sender</Text>

        {p.receiverName ? (
          <>
            <Text style={s.tiny}>Collected by</Text>
            <Pressable onPress={() => void Linking.openURL(`tel:${p.receiverPhone}`)}>
              <Text style={s.body}>
                {p.receiverName} · {p.receiverPhone}
              </Text>
            </Pressable>
          </>
        ) : null}
        {p.purpose === 'EXCESS_LUGGAGE' ? <Text style={s.muted}>The sender takes it back at arrivals.</Text> : null}
      </View>
    </View>
  );
}
