import {
  BASE_FARE_INTERCITY,
  BASE_FARE_INTRACITY,
  EQUIPMENT_FEE_DOLLY,
  EQUIPMENT_FEE_WINCH,
  EXTRA_KM_RATE,
  INCLUDED_BASE_KM,
  LIMITS,
  WA_ADMIN_MALANG,
  WA_ADMIN_SURABAYA,
} from '../config/constants';

export type CityArea =
  | 'Malang Raya'
  | 'Surabaya Raya'
  | 'Antar-Kota (Malang ↔ Surabaya)';

export type TruckType =
  | 'Towing Gendong (Flatbed)'
  | 'Towing Hidrolik (Low-Angle)';

export type VehicleCondition =
  | 'Normal / Bisa Didorong'
  | 'Ban Terkunci / Rem Macet'
  | 'Bekas Kecelakaan / Roda Patah';

export type ReviewTag =
  | 'Aman untuk mobil ceper'
  | 'Respon cepat'
  | 'Driver ramah'
  | 'Alat lengkap';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface PriceBreakdown {
  baseFare: number;
  extraKm: number;
  extraDistanceFare: number;
  equipmentFee: number;
  equipmentLabel: string | null;
  totalPrice: number;
}

export interface OrderDraftInput {
  userPhone: string;
  cityArea: CityArea;
  pickupAddress: string;
  pickupCoords: Coordinates | null;
  dropoffAddress: string;
  dropoffCoords: Coordinates | null;
  distanceKm: number;
  truckType: TruckType;
  vehicleCondition: VehicleCondition;
  vehicleDetail: string;
  notes: string;
}

export interface OrderSummary extends OrderDraftInput {
  id: string;
  userName: string;
  userEmail: string;
  estimatedPrice: number;
  breakdown: PriceBreakdown;
  whatsappUrl: string;
  targetWaNumber: string;
  createdAtLabel: string;
}

export interface CustomerReview {
  id: string;
  userId: string;
  userName: string;
  userPhoto: string;
  rating: number;
  tags: ReviewTag[];
  comment: string;
  createdAtMs: number;
}

export const CITY_AREAS: Array<{
  value: CityArea;
  label: string;
  coverage: string;
  defaultKm: number;
}> = [
  {
    value: 'Malang Raya',
    label: 'Malang Raya',
    coverage: 'Kota Malang, Kab. Malang, Kota Batu',
    defaultKm: 8,
  },
  {
    value: 'Surabaya Raya',
    label: 'Surabaya Raya',
    coverage: 'Surabaya, Sidoarjo, Gresik',
    defaultKm: 10,
  },
  {
    value: 'Antar-Kota (Malang ↔ Surabaya)',
    label: 'Antar-Kota (MLG ↔ SBY)',
    coverage: 'Tol Pandaan–Malang / Surabaya–Gempol',
    defaultKm: 92,
  },
];

export const TRUCK_TYPES: Array<{
  value: TruckType;
  title: string;
  subtitle: string;
  badge: string;
}> = [
  {
    value: 'Towing Gendong (Flatbed)',
    title: 'Towing Gendong (Flatbed)',
    subtitle: 'Mobil standar, matic mati total, moge, dan pengiriman antar-kota.',
    badge: 'Standar & Matic',
  },
  {
    value: 'Towing Hidrolik (Low-Angle)',
    title: 'Towing Hidrolik (Low-Angle)',
    subtitle: 'Sudut landai khusus mobil ceper, sport, dan ground clearance rendah.',
    badge: 'Aman Mobil Ceper',
  },
];

export const VEHICLE_CONDITIONS: Array<{
  value: VehicleCondition;
  label: string;
  equipmentNote: string;
  fee: number;
}> = [
  {
    value: 'Normal / Bisa Didorong',
    label: 'Normal / Bisa Didorong',
    equipmentNote: 'Tanpa alat bantu tambahan',
    fee: 0,
  },
  {
    value: 'Ban Terkunci / Rem Macet',
    label: 'Ban Terkunci / Rem Macet',
    equipmentNote: 'Otomatis tambah alat bantu Dolly',
    fee: EQUIPMENT_FEE_DOLLY,
  },
  {
    value: 'Bekas Kecelakaan / Roda Patah',
    label: 'Bekas Kecelakaan / Roda Patah',
    equipmentNote: 'Otomatis tambah Winch khusus',
    fee: EQUIPMENT_FEE_WINCH,
  },
];

export const REVIEW_TAGS: ReviewTag[] = [
  'Aman untuk mobil ceper',
  'Respon cepat',
  'Driver ramah',
  'Alat lengkap',
];

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  return 'Rp ' + rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function calculatePriceBreakdown(
  cityArea: CityArea,
  distanceKm: number,
  vehicleCondition: VehicleCondition,
): PriceBreakdown {
  const safeKm = Math.min(
    LIMITS.MAX_DISTANCE_KM,
    Math.max(LIMITS.MIN_DISTANCE_KM, Math.round(Number.isFinite(distanceKm) ? distanceKm : 1)),
  );

  const baseFare =
    cityArea === 'Antar-Kota (Malang ↔ Surabaya)'
      ? BASE_FARE_INTERCITY
      : BASE_FARE_INTRACITY;

  const extraKm = Math.max(0, safeKm - INCLUDED_BASE_KM);
  const extraDistanceFare = extraKm * EXTRA_KM_RATE;

  let equipmentFee = 0;
  let equipmentLabel: string | null = null;
  if (vehicleCondition === 'Ban Terkunci / Rem Macet') {
    equipmentFee = EQUIPMENT_FEE_DOLLY;
    equipmentLabel = 'Alat bantu Dolly (Ban terkunci)';
  } else if (vehicleCondition === 'Bekas Kecelakaan / Roda Patah') {
    equipmentFee = EQUIPMENT_FEE_WINCH;
    equipmentLabel = 'Alat bantu Winch khusus';
  }

  const totalPrice = baseFare + extraDistanceFare + equipmentFee;

  return {
    baseFare,
    extraKm,
    extraDistanceFare,
    equipmentFee,
    equipmentLabel,
    totalPrice,
  };
}

export function getGoogleMapsUrl(coords: Coordinates): string {
  return `https://maps.google.com/?q=${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`;
}

export function estimateHaversineKm(from: Coordinates, to: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(from.lat)) *
      Math.cos(toRad(to.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const roadEstimate = earthRadiusKm * c * 1.25;
  return Math.max(LIMITS.MIN_DISTANCE_KM, Math.min(LIMITS.MAX_DISTANCE_KM, Math.round(roadEstimate)));
}

export function getTargetWhatsAppNumber(cityArea: CityArea): string {
  if (cityArea === 'Surabaya Raya') {
    return WA_ADMIN_SURABAYA;
  }
  return WA_ADMIN_MALANG;
}

export function buildWhatsAppDispatchUrl(params: {
  userName: string;
  userEmail: string;
  order: OrderDraftInput;
  totalPrice: number;
}): string {
  const { userName, userEmail, order, totalPrice } = params;
  const targetWa = getTargetWhatsAppNumber(order.cityArea);
  const pickupMapsLink = order.pickupCoords ? getGoogleMapsUrl(order.pickupCoords) : null;
  const dropoffMapsLink = order.dropoffCoords ? getGoogleMapsUrl(order.dropoffCoords) : null;

  const lines = [
    '*PERMINTAAN TOWING DARURAT — LOWKEY*',
    '',
    `Pemesan: ${userName}`,
    `No. HP Pemesan: ${order.userPhone.trim()}`,
    `Email Gmail: ${userEmail}`,
    `Area Operasional: ${order.cityArea}`,
    `Titik Jemput: ${order.pickupAddress.trim()}`,
    pickupMapsLink
      ? `Pin GPS Jemput: ${pickupMapsLink}`
      : 'Pin GPS Jemput: (Belum dipilih di peta/GPS)',
    `Tujuan: ${order.dropoffAddress.trim()}`,
    dropoffMapsLink ? `Pin GPS Tujuan: ${dropoffMapsLink}` : null,
    `Estimasi Jarak: ${Math.round(order.distanceKm)} km`,
    `Jenis Armada: ${order.truckType}`,
    `Kondisi Kendaraan: ${order.vehicleCondition}`,
    `Detail Kendaraan: ${order.vehicleDetail.trim()}`,
    order.notes.trim() ? `Catatan Lokasi: ${order.notes.trim()}` : null,
    '',
    `Total Estimasi Tarif: *${formatRupiah(totalPrice)}*`,
    '(Catatan: Biaya tol menyesuaikan rute aktual di lapangan)',
  ].filter((line): line is string => line !== null);

  return `https://wa.me/${targetWa}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function validateOrderInput(input: OrderDraftInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const phone = input.userPhone.trim();
  const phoneDigits = phone.replace(/\D/g, '');
  const pickup = input.pickupAddress.trim();
  const dropoff = input.dropoffAddress.trim();
  const vehicle = input.vehicleDetail.trim();
  const notes = input.notes.trim();

  if (
    phone.length < LIMITS.MIN_PHONE_LEN ||
    phone.length > LIMITS.MAX_PHONE_LEN ||
    !/^[0-9+\-\s]+$/.test(phone) ||
    phoneDigits.length < LIMITS.MIN_PHONE_LEN
  ) {
    errors.userPhone =
      'Masukkan nomor HP / WhatsApp aktif yang valid (9–20 karakter, misal 082142693705).';
  }

  if (pickup.length < LIMITS.MIN_ADDRESS_LEN) {
    errors.pickupAddress = `Alamat titik jemput minimal ${LIMITS.MIN_ADDRESS_LEN} karakter.`;
  } else if (pickup.length > LIMITS.MAX_ADDRESS_LEN) {
    errors.pickupAddress = `Alamat titik jemput maksimal ${LIMITS.MAX_ADDRESS_LEN} karakter.`;
  }

  if (dropoff.length < LIMITS.MIN_ADDRESS_LEN) {
    errors.dropoffAddress = `Alamat tujuan minimal ${LIMITS.MIN_ADDRESS_LEN} karakter.`;
  } else if (dropoff.length > LIMITS.MAX_ADDRESS_LEN) {
    errors.dropoffAddress = `Alamat tujuan maksimal ${LIMITS.MAX_ADDRESS_LEN} karakter.`;
  }

  if (vehicle.length < LIMITS.MIN_VEHICLE_LEN) {
    errors.vehicleDetail = `Detail kendaraan & nomor polisi minimal ${LIMITS.MIN_VEHICLE_LEN} karakter.`;
  } else if (vehicle.length > LIMITS.MAX_VEHICLE_LEN) {
    errors.vehicleDetail = `Detail kendaraan maksimal ${LIMITS.MAX_VEHICLE_LEN} karakter.`;
  }

  if (notes.length > LIMITS.MAX_NOTES_LEN) {
    errors.notes = `Catatan lokasi maksimal ${LIMITS.MAX_NOTES_LEN} karakter.`;
  }

  if (
    !Number.isFinite(input.distanceKm) ||
    input.distanceKm < LIMITS.MIN_DISTANCE_KM ||
    input.distanceKm > LIMITS.MAX_DISTANCE_KM
  ) {
    errors.distanceKm = `Estimasi jarak harus antara ${LIMITS.MIN_DISTANCE_KM} hingga ${LIMITS.MAX_DISTANCE_KM} km.`;
  }

  return errors;
}

export function validateReviewInput(input: {
  rating: number;
  tags: ReviewTag[];
  comment: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const comment = input.comment.trim();

  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    errors.rating = 'Pilih rating bintang antara 1 sampai 5.';
  }

  if (input.tags.length > LIMITS.MAX_REVIEW_TAGS) {
    errors.tags = `Maksimal ${LIMITS.MAX_REVIEW_TAGS} tag dapat dipilih.`;
  }

  if (comment.length < LIMITS.MIN_COMMENT_LEN) {
    errors.comment = `Komentar minimal ${LIMITS.MIN_COMMENT_LEN} karakter.`;
  } else if (comment.length > LIMITS.MAX_COMMENT_LEN) {
    errors.comment = `Komentar maksimal ${LIMITS.MAX_COMMENT_LEN} karakter.`;
  }

  return errors;
}

export function calculateReviewStats(reviews: CustomerReview[]): {
  averageRating: number;
  totalCount: number;
} {
  if (reviews.length === 0) {
    return { averageRating: 0, totalCount: 0 };
  }
  const sum = reviews.reduce((acc, item) => acc + item.rating, 0);
  const averageRating = Math.round((sum / reviews.length) * 10) / 10;
  return { averageRating, totalCount: reviews.length };
}
