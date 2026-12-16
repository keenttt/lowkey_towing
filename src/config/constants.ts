// ============================================================================
// KONSTANTA KONTAK DARURAT & ADMIN WHATSAPP LOWKEY
// Ganti nomor di bawah ini dengan nomor resmi operasional Anda (format 62...)
// ============================================================================
export const WA_ADMIN_MALANG = '6282142693705';
export const WA_ADMIN_SURABAYA = '6282142693705';
export const TELEPON_DARURAT = '+6282142693705';
export const TELEPON_DARURAT_DISPLAY = '0821-4269-3705';

// ============================================================================
// KONSTANTA TARIF & BATAS VALIDASI (Sinkron dengan firestore.rules)
// ============================================================================
export const BASE_FARE_INTRACITY = 600_000; // 0-10 km pertama Malang Raya / Surabaya Raya
export const BASE_FARE_INTERCITY = 1_250_000; // Rute Antar-Kota Malang <-> Surabaya
export const EXTRA_KM_RATE = 15_000; // Tarif per km di atas 10 km
export const INCLUDED_BASE_KM = 10;

export const EQUIPMENT_FEE_DOLLY = 150_000; // Alat bantu Dolly (Ban terkunci / rem macet)
export const EQUIPMENT_FEE_WINCH = 250_000; // Alat bantu Winch khusus (Kecelakaan / roda patah)

export const LIMITS = {
  MIN_DISTANCE_KM: 1,
  MAX_DISTANCE_KM: 300,
  MIN_PHONE_LEN: 9,
  MAX_PHONE_LEN: 20,
  MIN_ADDRESS_LEN: 5,
  MAX_ADDRESS_LEN: 300,
  MIN_VEHICLE_LEN: 3,
  MAX_VEHICLE_LEN: 160,
  MAX_NOTES_LEN: 300,
  MIN_COMMENT_LEN: 3,
  MAX_COMMENT_LEN: 250,
  MAX_REVIEW_TAGS: 4,
} as const;
