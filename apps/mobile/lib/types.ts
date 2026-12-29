/** Mirrors the DTOs the services return. Kept by hand — the OpenAPI documents
 *  at /v3/api-docs are the source of truth if these ever disagree. */

export type ListingKind =
  | 'RENT_ITEM'
  | 'SELL_ITEM'
  | 'TRADE_SERVICE'
  | 'SKILL_FOR_HIRE'
  | 'TEACHING'
  | 'SPACE_OR_VEHICLE'
  | 'OPEN_NEED'
  | 'PARCEL_CARRY';

export type Unit = 'HOUR' | 'DAY' | 'WEEK' | 'SESSION' | 'ITEM' | 'HALF_KG';

export type RequestStatus =
  | 'SENT'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED';

export interface TagRef {
  id: string;
  slug: string;
  label: string;
  kind: string;
  relation: string | null;
}

export interface Me {
  id: string;
  displayName: string;
  phone: string | null;
  photoUrl: string | null;
  areaLabel: string | null;
  lat: number | null;
  lon: number | null;
  searchRadiusKm: number;
  openToRequests: boolean;
  bio: string | null;
  ratingAvg: number | null;
  completedCount: number;
  /** "We have seen ID", not "we vouch for them". */
  idChecked: boolean;
  idCheckedAt: string | null;
  professional: boolean;
  role: "MEMBER" | "ADMIN";
  tags: TagRef[];
}

export interface PublicProfile {
  id: string;
  displayName: string;
  photoUrl: string | null;
  areaLabel: string | null;
  bio: string | null;
  ratingAvg: number | null;
  completedCount: number;
  idChecked: boolean;
  idCheckedAt: string | null;
  professional: boolean;
  trade: string | null;
  businessName: string | null;
  openToRequests: boolean;
  tags: TagRef[];
  distanceKm: number | null;
}

export interface Owner {
  id: string;
  displayName: string | null;
  photoUrl: string | null;
  areaLabel: string | null;
  idChecked: boolean;
  professional: boolean;
  trade: string | null;
}

export type TripMode = 'FLIGHT' | 'TRAIN' | 'BUS' | 'CAR' | 'TWO_WHEELER' | 'OTHER';

/** The journey behind a PARCEL_CARRY listing. */
export interface Trip {
  travelDate: string;
  fromLabel: string;
  toLabel: string;
  mode: TripMode;
  /** Null for a guest, and on anything that is not a flight. */
  flightNo: string | null;
  spareGrams: number;
}

export interface ListingCard {
  id: string;
  kind: ListingKind;
  title: string;
  priceMinor: number | null;
  unit: Unit | null;
  buyPriceMinor: number | null;
  currency: string;
  photoUrl: string | null;
  lat: number;
  lon: number;
  distanceKm: number;
  owner: Owner;
  status: string;
  homeVisit: boolean;
  /** Only on PARCEL_CARRY. */
  trip: Trip | null;
}

export interface Photo {
  id: string;
  url: string;
  sortOrder: number;
}

export interface AvailabilityRule {
  weekday: number;
  from: string;
  to: string;
}

export interface Listing {
  id: string;
  kind: ListingKind;
  title: string;
  description: string | null;
  priceMinor: number | null;
  unit: Unit | null;
  depositMinor: number;
  buyPriceMinor: number | null;
  currency: string;
  lat: number;
  lon: number;
  status: string;
  tags: string[];
  photos: Photo[];
  availability: AvailabilityRule[];
  owner: Owner;
  distanceKm: number | null;
  mine: boolean;
  homeVisit: boolean;
  /** Only on PARCEL_CARRY. */
  trip: Trip | null;
}

export interface FeedPage {
  items: ListingCard[];
  nextCursor: string | null;
  radiusKm: number;
}

export interface Breakdown {
  rateMinor: number;
  unit: string;
  units: number;
  amountMinor: number;
  depositMinor: number;
  feeMinor: number;
  feeLabel: string;
  totalMinor: number;
  currency: string;
  settlementNote: string;
}

export interface Transition {
  from: string | null;
  to: string;
  actorId: string | null;
  reason: string | null;
  at: string;
}

export type ParcelPurpose = 'PARCEL' | 'EXCESS_LUGGAGE';

/** What the sender declared. Written once, so both sides always see the same thing. */
export interface Parcel {
  purpose: ParcelPurpose;
  contents: string;
  weightGrams: number;
  declaredValueMinor: number;
  wrappedPhotoUrl: string;
  fromLabel: string;
  toLabel: string;
  mode: TripMode;
  flightNo: string | null;
  /** Null to the traveller until they accept, and always on excess luggage. */
  receiverName: string | null;
  receiverPhone: string | null;
  declaredAt: string;
  /** When the traveller said it was delivered. */
  deliveryClaimedAt: string | null;
  /** Only the sender is ever sent this. The traveller has to be given it. */
  deliveryCode: string | null;
  deliveryCodeLocked: boolean;
}

export interface NewParcel {
  listingId: string;
  purpose: ParcelPurpose;
  contents: string;
  weightGrams: number;
  declaredValueMinor: number;
  wrappedPhotoKey: string;
  nothingProhibited: boolean;
  flightNo: string | null;
  receiverName: string | null;
  receiverPhone: string | null;
  message?: string;
}

export interface BookingRequest {
  id: string;
  listingId: string;
  listingTitle: string;
  requesterId: string;
  ownerId: string;
  startDate: string;
  endDate: string;
  units: number;
  unit: string;
  message: string | null;
  status: RequestStatus;
  breakdown: Breakdown;
  createdAt: string;
  expiresAt: string;
  unreadCount: number;
  iAmOwner: boolean;
  history: Transition[];
  /** Only when the request is to carry something on a trip. */
  parcel: Parcel | null;
}

export interface ChatMessage {
  id: string;
  requestId: string;
  senderId: string;
  body: string;
  sentAt: string;
  readAt: string | null;
}

export interface ParsedQuery {
  terms: string[];
  tags: string[];
  kinds: string[];
  radiusKm: number | null;
  day: string | null;
  source: string;
}

export interface SearchListingHit {
  id: string;
  kind: ListingKind;
  title: string;
  description: string | null;
  priceMinor: number | null;
  unit: Unit | null;
  buyPriceMinor: number | null;
  currency: string;
  photoUrl: string | null;
  lat: number;
  lon: number;
  distanceKm: number;
  ownerId: string;
  ownerName: string | null;
  ownerPhoto: string | null;
  ownerRating: number | null;
  areaLabel: string | null;
  relevance: number;
}

export interface SearchMemberHit {
  id: string;
  displayName: string | null;
  photoUrl: string | null;
  areaLabel: string | null;
  bio: string | null;
  rating: number | null;
  distanceKm: number;
  tags: string[];
}

export interface SearchResponse {
  parsed: ParsedQuery;
  listings: SearchListingHit[];
  members: SearchMemberHit[];
  radiusKm: number;
  hasMore: boolean;
}

export interface MapResponse {
  pins: { id: string; lat: number; lon: number; priceMinor: number | null; kind: ListingKind; title: string }[];
  clusters: { lat: number; lon: number; count: number }[];
  total: number;
  clustered: boolean;
}

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  deepLink: string | null;
  state: string;
  createdAt: string;
  readAt: string | null;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  me: Me;
}

/* ---- verification and professionals ------------------------------------ */

export type VerificationKind = 'IDENTITY' | 'PROFESSIONAL';

export type VerificationState =
  | 'SUBMITTED'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'NONE';

export interface VerificationStatus {
  id: string;
  kind: VerificationKind;
  state: VerificationState;
  memberNote: string | null;
  /** Why it was refused — the member needs this to fix it and re-apply. */
  decisionNote: string | null;
  submittedAt: string;
  decidedAt: string | null;
  open: boolean;
}

export interface MyVerification {
  idChecked: boolean;
  idCheckedAt: string | null;
  identityState: VerificationState;
  professionalState: VerificationState;
  canGoProfessional: boolean;
  isProfessional: boolean;
  history: VerificationStatus[];
}

export const TRADES = [
  'ELECTRICIAN',
  'PLUMBER',
  'AC_SERVICE',
  'APPLIANCE_REPAIR',
  'CARPENTER',
  'PAINTER',
  'PEST_CONTROL',
  'CLEANING',
  'HOUSE_HELP',
  'COOK',
  'DRIVER',
  'MOVER',
  'GARDENER',
  'BEAUTICIAN',
  'TUTOR',
  'IT_SUPPORT',
  'OTHER',
] as const;

export type Trade = (typeof TRADES)[number];

export interface ProfessionalProfile {
  userId: string;
  displayName: string | null;
  trade: Trade;
  businessName: string | null;
  about: string | null;
  /** A published business address — exact, unlike a member's fuzzed home point. */
  shopAddress: string | null;
  shopLat: number | null;
  shopLon: number | null;
  serviceRadiusKm: number;
  yearsExperience: number | null;
  licenceRef: string | null;
  insuranceRef: string | null;
  languages: string | null;
  contactPhone: string | null;
  state: 'PENDING' | 'ACTIVE' | 'SUSPENDED';
  idChecked: boolean;
  idCheckedAt: string | null;
  createdAt: string;
}

export interface ReviewItem {
  id: string;
  userId: string;
  displayName: string | null;
  phone: string | null;
  kind: VerificationKind;
  state: VerificationState;
  memberNote: string | null;
  evidenceKeys: string[];
  submittedAt: string;
  /** When the evidence should be destroyed. */
  purgeAfter: string | null;
  professional: ProfessionalProfile | null;
}
