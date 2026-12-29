import { useMutation, useQuery } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ApiError, api, uploadPhoto } from '@/lib/api';
import { day, kilos, money, toGrams } from '@/lib/format';
import { radius, space } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';
import type { ParcelPurpose, Trip } from '@/lib/types';

/**
 * Asking a traveller to carry something, as on web. The button stays off until
 * there is a photo of it wrapped, but that is only a courtesy: the server
 * refuses a parcel without one.
 */
export function ParcelSheet({ listingId, trip, onClose }: { listingId: string; trip: Trip; onClose: () => void }) {
  const { s, colors } = useTheme();
  const router = useRouter();
  const isFlight = trip.mode === 'FLIGHT';

  const [purpose, setPurpose] = useState<ParcelPurpose>('PARCEL');
  const [weight, setWeight] = useState('0.5');
  const [contents, setContents] = useState('');
  const [value, setValue] = useState('');
  const [photo, setPhoto] = useState<{ uri: string; mimeType: string } | null>(null);
  const [flightNo, setFlightNo] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [message, setMessage] = useState('');
  const [declared, setDeclared] = useState(false);

  const excess = purpose === 'EXCESS_LUGGAGE';
  const grams = toGrams(weight);

  // Asked fresh: a check approved since they signed in must not read as missing.
  const mine = useQuery({ queryKey: ['my-id-check'], queryFn: api.me.get, staleTime: 0 });
  const needsIdCheck = mine.data !== undefined && !mine.data.idChecked;

  const quote = useQuery({
    queryKey: ['parcel-quote', listingId, grams],
    queryFn: () => api.requests.quoteParcel(listingId, grams!),
    enabled: grams !== null,
    retry: false,
  });

  const send = useMutation({
    mutationFn: async () => {
      const wrappedPhotoKey = await uploadPhoto(photo!.uri, photo!.mimeType);
      return api.requests.createParcel({
        listingId,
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
    onSuccess: (request) => {
      onClose();
      router.push(`/requests/${request.id}`);
    },
  });

  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setPhoto({ uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg' });
    }
  }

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
  const off = send.isPending || missing !== null || quote.isError;

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
      <View
        style={{
          maxHeight: '92%',
          backgroundColor: colors.card,
          borderTopLeftRadius: radius.lg,
          borderTopRightRadius: radius.lg,
        }}
      >
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3] }} keyboardShouldPersistTaps="handled">
          <View style={s.between}>
            <Text style={[s.h2, s.grow]}>
              {trip.fromLabel} → {trip.toLabel}
            </Text>
            <Pressable onPress={onClose} style={s.chip}>
              <Text style={s.chipText}>Close</Text>
            </Pressable>
          </View>
          <Text style={s.muted}>
            {day(trip.travelDate)}
            {trip.flightNo ? ` · ${trip.flightNo}` : ''}
          </Text>

          {/* There is no ID check screen on mobile yet, so this says where it is. */}
          {needsIdCheck ? (
            <View style={s.notice}>
              <Text style={s.body}>
                We check ID before anyone sends a parcel, because somebody else will be carrying it. For now you can
                only do that on the website, under your profile. A person looks at it, so it is not instant.
              </Text>
            </View>
          ) : null}

          {isFlight ? (
            <View style={s.wrap}>
              <Pressable style={[s.chip, !excess && s.chipOn]} onPress={() => setPurpose('PARCEL')}>
                <Text style={[s.chipText, !excess && s.chipTextOn]}>A parcel</Text>
              </Pressable>
              <Pressable style={[s.chip, excess && s.chipOn]} onPress={() => setPurpose('EXCESS_LUGGAGE')}>
                <Text style={[s.chipText, excess && s.chipTextOn]}>My excess luggage</Text>
              </Pressable>
            </View>
          ) : null}
          {excess ? (
            <Text style={s.muted}>
              For when your own bag is over the limit. You hand it over at the airport and take it back at arrivals, so
              you both have to be on the same flight.
            </Text>
          ) : null}

          <View style={s.row}>
            <View style={s.grow}>
              <Text style={s.tiny}>Weight (kg)</Text>
              <TextInput style={s.input} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" />
            </View>
            <View style={s.grow}>
              <Text style={s.tiny}>Value (₹)</Text>
              <TextInput
                style={s.input}
                value={value}
                onChangeText={setValue}
                keyboardType="decimal-pad"
                placeholder="1500"
                placeholderTextColor={colors.muted}
              />
            </View>
          </View>
          <Text style={s.muted}>Priced per half kilo, rounded up.</Text>

          <Text style={s.tiny}>Exactly what is inside</Text>
          <TextInput
            style={[s.input, { minHeight: 60 }]}
            multiline
            maxLength={300}
            value={contents}
            onChangeText={setContents}
            placeholder={excess ? 'One pair of shoes, two shirts' : 'Two paperback books and a birthday card'}
            placeholderTextColor={colors.muted}
          />

          <Pressable style={[s.btn, s.btnGhost]} onPress={pickPhoto}>
            <Text style={s.btnTextGhost}>{photo ? 'Change the photo' : 'Add a photo of it wrapped'}</Text>
          </Pressable>
          {photo ? (
            <Image source={{ uri: photo.uri }} style={s.thumb} resizeMode="contain" />
          ) : (
            <Text style={s.muted}>
              Wrap it first. They see this before they answer, and check the parcel against it when you hand it over.
            </Text>
          )}

          {excess ? (
            <TextInput
              style={s.input}
              value={flightNo}
              onChangeText={setFlightNo}
              autoCapitalize="characters"
              placeholder="Your flight number, like 6E 2043"
              placeholderTextColor={colors.muted}
            />
          ) : (
            <>
              <TextInput
                style={s.input}
                value={receiverName}
                onChangeText={setReceiverName}
                maxLength={60}
                placeholder="Who collects it"
                placeholderTextColor={colors.muted}
              />
              <TextInput
                style={s.input}
                value={receiverPhone}
                onChangeText={setReceiverPhone}
                keyboardType="phone-pad"
                placeholder="Their phone"
                placeholderTextColor={colors.muted}
              />
            </>
          )}

          <TextInput
            style={[s.input, { minHeight: 60 }]}
            multiline
            maxLength={500}
            value={message}
            onChangeText={setMessage}
            placeholder="Hi, I can bring it to you the evening before."
            placeholderTextColor={colors.muted}
          />

          <Pressable
            style={[s.card, s.cardBody]}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: declared }}
            onPress={() => setDeclared((d) => !d)}
          >
            <Text style={s.h3}>{declared ? '☑' : '☐'} That is everything in it, and none of it is prohibited</Text>
            <Text style={s.muted}>
              No drugs, weapons, cash, or anything flammable{isFlight ? ' or barred by the airline' : ''}. They may ask
              you to open it before they take it. This is kept with the request.
            </Text>
          </Pressable>

          {quote.data ? (
            <View style={[s.card, s.cardBody]}>
              <View style={s.between}>
                <Text style={s.body}>
                  {money(quote.data.rateMinor, quote.data.currency)} × {quote.data.units} half kilo
                  {quote.data.units > 1 ? 's' : ''}
                </Text>
                <Text style={s.body}>{money(quote.data.amountMinor, quote.data.currency)}</Text>
              </View>
              <View style={s.between}>
                <Text style={s.muted}>{quote.data.feeLabel}</Text>
                <Text style={s.body}>{money(quote.data.feeMinor, quote.data.currency)}</Text>
              </View>
              <View style={[s.between, { borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: 8 }]}>
                <Text style={s.h3}>Total for {grams === null ? '' : kilos(grams)}</Text>
                <Text style={s.price}>{money(quote.data.totalMinor, quote.data.currency)}</Text>
              </View>
              <Text style={s.muted}>{quote.data.settlementNote}</Text>
            </View>
          ) : null}

          {quote.isError || send.isError ? (
            <View style={s.error}>
              <Text style={s.errorText}>{((send.error ?? quote.error) as ApiError).message}</Text>
            </View>
          ) : null}

          <Pressable style={[s.btn, off && s.disabled]} onPress={() => send.mutate()} disabled={off}>
            <Text style={s.btnText}>{send.isPending ? 'Sending…' : (missing ?? 'Ask them to carry it')}</Text>
          </Pressable>
        </ScrollView>
      </View>
    </View>
  );
}
