import { useMutation, useQuery } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SignInPrompt } from '@/components/SignInPrompt';
import { ApiError, api, uploadPhoto } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { KINDS, KIND_LABEL, MODES, MODE_LABEL, UNITS, toGrams, today } from '@/lib/format';
import { useTheme } from '@/lib/useTheme';
import type { ListingKind, TripMode, Unit } from '@/lib/types';

export default function NewListingScreen() {
  const { s, colors } = useTheme();
  const router = useRouter();
  const { me, loading } = useAuth();

  const [kind, setKind] = useState<ListingKind>('RENT_ITEM');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [unit, setUnit] = useState<Unit>('DAY');
  const [deposit, setDeposit] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [travelDate, setTravelDate] = useState(today());
  const [mode, setMode] = useState<TripMode>('FLIGHT');
  const [flightNo, setFlightNo] = useState('');
  const [spare, setSpare] = useState('');
  const [photo, setPhoto] = useState<{ uri: string; mimeType: string } | null>(null);

  const vocabulary = useQuery({ queryKey: ['tags'], queryFn: () => api.tags.all() });

  const toMinor = (value: string) => (value.trim() === '' ? null : Math.round(Number(value) * 100));
  const isNeed = kind === 'OPEN_NEED';
  const isSale = kind === 'SELL_ITEM';
  const isTrip = kind === 'PARCEL_CARRY';
  const spareGrams = toGrams(spare);
  // A trip names itself. The place names have to be in the title, because that
  // is what search reads.
  const heading = title.trim() || (isTrip ? `${from.trim()} to ${to.trim()}` : '');
  const tripReady =
    !isTrip ||
    (from.trim() !== '' &&
      to.trim() !== '' &&
      /^\d{4}-\d{2}-\d{2}$/.test(travelDate) &&
      spareGrams !== null &&
      price.trim() !== '' &&
      (mode !== 'FLIGHT' || flightNo.trim() !== ''));

  const publish = useMutation({
    mutationFn: async () => {
      // The button is disabled without a home point; this covers signing out
      // between the tap and the request, so it fails with words, not a TypeError.
      if (me?.lat == null || me?.lon == null) {
        throw new Error('Set your home point on the Me tab first.');
      }
      const { lat, lon } = me;
      const listing = await api.listings.create({
        kind,
        title: heading,
        description: description.trim() || null,
        priceMinor: isNeed || isSale ? null : toMinor(price),
        unit: isNeed || isSale || isTrip ? null : unit,
        depositMinor: isTrip ? 0 : (toMinor(deposit) ?? 0),
        buyPriceMinor: isSale ? toMinor(price) : null,
        // Never a made-up point. The home point is already rounded to
        // ~100 m, which is what a listing should carry.
        lat,
        lon,
        tags,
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
      if (photo) {
        const key = await uploadPhoto(photo.uri, photo.mimeType);
        await api.listings.attachPhoto(listing.id, key);
      }
      return listing;
    },
    onSuccess: (listing) => {
      setTitle('');
      setDescription('');
      setPrice('');
      setDeposit('');
      setFrom('');
      setTo('');
      setFlightNo('');
      setSpare('');
      setPhoto(null);
      setTags([]);
      router.push(`/l/${listing.id}`);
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

  if (!me) {
    return loading ? null : (
      <SignInPrompt
        title="List something"
        body="Sign in to offer a thing, a skill or a space to the people around you."
        returnTo="/new"
      />
    );
  }

  // A listing is placed at the member's home point. Without one there is nowhere
  // honest to put it, so the form says so instead of guessing.
  const noLocation = me.lat == null || me.lon == null;
  const cannotPublish = publish.isPending || heading.length < 3 || !tripReady || noLocation;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text style={s.tiny}>What is it?</Text>
      <View style={s.wrap}>
        {KINDS.map((k) => (
          <Pressable key={k} style={[s.chip, kind === k && s.chipOn]} onPress={() => setKind(k)}>
            <Text style={[s.chipText, kind === k && s.chipTextOn]}>{KIND_LABEL[k]}</Text>
          </Pressable>
        ))}
      </View>

      {isTrip ? (
        <>
          <Text style={s.muted}>
            Going somewhere with room in your bag? Carry a neighbour&apos;s parcel to the airport, across town or to
            another city, or take someone&apos;s excess luggage on your flight.
          </Text>
          <TextInput
            style={s.input}
            value={from}
            onChangeText={setFrom}
            maxLength={80}
            placeholder="Leaving from"
            placeholderTextColor={colors.muted}
          />
          <TextInput
            style={s.input}
            value={to}
            onChangeText={setTo}
            maxLength={80}
            placeholder="Going to (a city, an area, the airport)"
            placeholderTextColor={colors.muted}
          />
          <Text style={s.tiny}>Travel date (YYYY-MM-DD)</Text>
          <TextInput style={s.input} value={travelDate} onChangeText={setTravelDate} placeholder={today()} />
          <View style={s.wrap}>
            {MODES.map((m) => (
              <Pressable key={m} style={[s.chip, mode === m && s.chipOn]} onPress={() => setMode(m)}>
                <Text style={[s.chipText, mode === m && s.chipTextOn]}>{MODE_LABEL[m]}</Text>
              </Pressable>
            ))}
          </View>
          {mode === 'FLIGHT' ? (
            <TextInput
              style={s.input}
              value={flightNo}
              onChangeText={setFlightNo}
              autoCapitalize="characters"
              placeholder="Flight number, like 6E 2043"
              placeholderTextColor={colors.muted}
            />
          ) : null}
          <TextInput
            style={s.input}
            value={spare}
            onChangeText={setSpare}
            keyboardType="decimal-pad"
            placeholder="Room to spare, in kg"
            placeholderTextColor={colors.muted}
          />
        </>
      ) : null}

      <TextInput
        style={s.input}
        value={title}
        onChangeText={setTitle}
        placeholder={isTrip ? 'Title (optional)' : 'Aluminium ladder, 3 m'}
        placeholderTextColor={colors.muted}
      />

      <TextInput
        style={[s.input, { minHeight: 90 }]}
        multiline
        value={description}
        onChangeText={setDescription}
        placeholder="Light enough to carry up a stairwell."
        placeholderTextColor={colors.muted}
      />

      {!isNeed ? (
        <View style={s.row}>
          <TextInput
            style={[s.input, s.grow]}
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            placeholder={isSale ? 'Sale price ₹' : isTrip ? 'Rate per half kilo ₹ (0 for a favour)' : 'Rate ₹'}
            placeholderTextColor={colors.muted}
          />
          {!isSale && !isTrip ? (
            <View style={s.wrap}>
              {UNITS.slice(0, 3).map((u) => (
                <Pressable key={u} style={[s.chip, unit === u && s.chipOn]} onPress={() => setUnit(u)}>
                  <Text style={[s.chipText, unit === u && s.chipTextOn]}>{u.toLowerCase()}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {!isNeed && !isTrip ? (
        <TextInput
          style={s.input}
          value={deposit}
          onChangeText={setDeposit}
          keyboardType="decimal-pad"
          placeholder="Refundable deposit ₹ (optional)"
          placeholderTextColor={colors.muted}
        />
      ) : null}

      <Pressable style={[s.btn, s.btnGhost]} onPress={pickPhoto}>
        <Text style={s.btnTextGhost}>{photo ? 'Change photo' : 'Add a photo'}</Text>
      </Pressable>
      {photo ? <Image source={{ uri: photo.uri }} style={s.thumb} resizeMode="cover" /> : null}

      <Text style={s.tiny}>Tags</Text>
      <View style={s.wrap}>
        {(vocabulary.data ?? []).slice(0, 30).map((tag) => (
          <Pressable
            key={tag.slug}
            style={[s.chip, tags.includes(tag.slug) && s.chipOn]}
            onPress={() =>
              setTags((prev) => (prev.includes(tag.slug) ? prev.filter((t) => t !== tag.slug) : [...prev, tag.slug]))
            }
          >
            <Text style={[s.chipText, tags.includes(tag.slug) && s.chipTextOn]}>{tag.label}</Text>
          </Pressable>
        ))}
      </View>

      {publish.isError ? (
        <View style={s.error}>
          <Text style={s.errorText}>{(publish.error as ApiError).message}</Text>
        </View>
      ) : null}

      {noLocation ? (
        <View style={s.notice}>
          <Text style={s.body}>Set your home point on the Me tab first, so neighbours can see how far away this is.</Text>
        </View>
      ) : null}

      <Pressable
        style={[s.btn, cannotPublish && s.disabled]}
        onPress={() => publish.mutate()}
        disabled={cannotPublish}
      >
        <Text style={s.btnText}>{publish.isPending ? 'Publishing…' : 'Publish'}</Text>
      </Pressable>
    </ScrollView>
  );
}
