import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { ListingCardView } from '@/components/ListingCardView';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { today } from '@/lib/format';
import { useTheme } from '@/lib/useTheme';

/**
 * For someone at the check-in desk whose bag is over the limit. It ignores the
 * radius, because the person who can help is on their flight and posted from
 * wherever they live.
 */
export function FlightFinder() {
  const { s, colors } = useTheme();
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
  const off = flightNo.trim() === '' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || found.isFetching;

  return (
    <View style={s.stack}>
      <View style={[s.card, s.cardBody]}>
        <Text style={s.h3}>Bag over the airline&apos;s limit?</Text>
        <Text style={s.muted}>Find someone on your flight with room to spare, even for half a kilo.</Text>
        <TextInput
          style={s.input}
          value={flightNo}
          onChangeText={setFlightNo}
          autoCapitalize="characters"
          placeholder="Flight number, like 6E 2043"
          placeholderTextColor={colors.muted}
        />
        <Text style={s.tiny}>Date (YYYY-MM-DD)</Text>
        <TextInput style={s.input} value={date} onChangeText={setDate} placeholder={today()} />
        <Pressable
          style={[s.btn, off && s.disabled]}
          disabled={off}
          onPress={() => (signedIn ? setAsked({ flightNo: flightNo.trim(), date }) : requireSignIn('/'))}
        >
          <Text style={s.btnText}>{found.isFetching ? 'Looking…' : signedIn ? 'Find' : 'Sign in to find'}</Text>
        </Pressable>
        {found.isError ? <Text style={s.errorText}>{(found.error as ApiError).message}</Text> : null}
        {found.data?.length === 0 ? (
          <Text style={s.muted}>Nobody on that flight has offered room yet.</Text>
        ) : null}
      </View>
      {found.data?.map((listing) => <ListingCardView key={listing.id} listing={listing} />)}
    </View>
  );
}
