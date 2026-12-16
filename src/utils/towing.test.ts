import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsAppDispatchUrl,
  calculatePriceBreakdown,
  calculateReviewStats,
  estimateHaversineKm,
  formatRupiah,
  getGoogleMapsUrl,
  validateOrderInput,
  validateReviewInput,
} from './towing';

test('formatRupiah formats Indonesian currency cleanly without decimals', () => {
  assert.equal(formatRupiah(600000), 'Rp 600.000');
  assert.equal(formatRupiah(1250000), 'Rp 1.250.000');
  assert.equal(formatRupiah(0), 'Rp 0');
});

test('calculatePriceBreakdown computes intracity within 10km correctly', () => {
  const result = calculatePriceBreakdown('Malang Raya', 8, 'Normal / Bisa Didorong');
  assert.equal(result.baseFare, 600000);
  assert.equal(result.extraKm, 0);
  assert.equal(result.extraDistanceFare, 0);
  assert.equal(result.equipmentFee, 0);
  assert.equal(result.totalPrice, 600000);
});

test('calculatePriceBreakdown computes intracity >10km + Dolly add-on correctly', () => {
  const result = calculatePriceBreakdown('Surabaya Raya', 15, 'Ban Terkunci / Rem Macet');
  assert.equal(result.baseFare, 600000);
  assert.equal(result.extraKm, 5);
  assert.equal(result.extraDistanceFare, 75000);
  assert.equal(result.equipmentFee, 150000);
  assert.equal(result.totalPrice, 825000);
});

test('calculatePriceBreakdown computes intercity + Winch add-on correctly', () => {
  const result = calculatePriceBreakdown(
    'Antar-Kota (Malang ↔ Surabaya)',
    90,
    'Bekas Kecelakaan / Roda Patah',
  );
  assert.equal(result.baseFare, 1250000);
  assert.equal(result.extraKm, 80);
  assert.equal(result.extraDistanceFare, 1200000);
  assert.equal(result.equipmentFee, 250000);
  assert.equal(result.totalPrice, 2700000);
});

test('getGoogleMapsUrl formats lat/lng coordinates to 6 decimals', () => {
  assert.equal(
    getGoogleMapsUrl({ lat: -7.96662, lng: 112.632632 }),
    'https://maps.google.com/?q=-7.966620,112.632632',
  );
});

test('estimateHaversineKm estimates Malang to Surabaya towing distance sensibly', () => {
  const km = estimateHaversineKm(
    { lat: -7.96662, lng: 112.632632 },
    { lat: -7.257472, lng: 112.752088 },
  );
  assert.ok(km >= 80 && km <= 120);
});

test('buildWhatsAppDispatchUrl routes to 6282142693705 and encodes userPhone and coords', () => {
  const url = buildWhatsAppDispatchUrl({
    userName: 'Budi Santoso',
    userEmail: 'budi@gmail.com',
    order: {
      userPhone: '082142693705',
      cityArea: 'Surabaya Raya',
      pickupAddress: 'Jl. Basuki Rahmat No. 12, Surabaya',
      pickupCoords: { lat: -7.265, lng: 112.742 },
      dropoffAddress: 'Bengkel Auto2000 HR Muhammad',
      dropoffCoords: { lat: -7.288, lng: 112.681 },
      distanceKm: 12,
      truckType: 'Towing Hidrolik (Low-Angle)',
      vehicleCondition: 'Ban Terkunci / Rem Macet',
      vehicleDetail: 'Honda Civic Turbo - L 1234 AB',
      notes: 'Posisi di pinggir jalan sebelah kiri',
    },
    totalPrice: 780000,
  });

  assert.ok(url.startsWith('https://wa.me/6282142693705?text='));
  const decoded = decodeURIComponent(url.split('?text=')[1]);
  assert.ok(decoded.includes('Budi Santoso'));
  assert.ok(decoded.includes('082142693705'));
  assert.ok(decoded.includes('budi@gmail.com'));
  assert.ok(decoded.includes('https://maps.google.com/?q=-7.265000,112.742000'));
  assert.ok(decoded.includes('https://maps.google.com/?q=-7.288000,112.681000'));
  assert.ok(decoded.includes('Towing Hidrolik (Low-Angle)'));
  assert.ok(decoded.includes('Rp 780.000'));
});

test('validateOrderInput enforces required field lengths, phone number, and bounds', () => {
  const invalid = validateOrderInput({
    userPhone: '123',
    cityArea: 'Malang Raya',
    pickupAddress: 'Jl',
    pickupCoords: null,
    dropoffAddress: 'Abc',
    dropoffCoords: null,
    distanceKm: 0,
    truckType: 'Towing Gendong (Flatbed)',
    vehicleCondition: 'Normal / Bisa Didorong',
    vehicleDetail: 'AB',
    notes: '',
  });
  assert.ok(invalid.userPhone);
  assert.ok(invalid.pickupAddress);
  assert.ok(invalid.dropoffAddress);
  assert.ok(invalid.vehicleDetail);
  assert.ok(invalid.distanceKm);

  const valid = validateOrderInput({
    userPhone: '0821-4269-3705',
    cityArea: 'Malang Raya',
    pickupAddress: 'Jl. Soekarno Hatta No. 10, Malang',
    pickupCoords: null,
    dropoffAddress: 'Bengkel Resmi Soekarno Hatta',
    dropoffCoords: null,
    distanceKm: 10,
    truckType: 'Towing Gendong (Flatbed)',
    vehicleCondition: 'Normal / Bisa Didorong',
    vehicleDetail: 'Honda Civic Turbo - N 1234 AB',
    notes: '',
  });
  assert.deepEqual(valid, {});
});

test('validateReviewInput enforces star bounds and 250 char comment cap', () => {
  const invalid = validateReviewInput({
    rating: 0,
    tags: [],
    comment: 'ok',
  });
  assert.ok(invalid.rating);
  assert.ok(invalid.comment);

  const overlong = validateReviewInput({
    rating: 5,
    tags: ['Respon cepat'],
    comment: 'a'.repeat(251),
  });
  assert.ok(overlong.comment);
});

test('calculateReviewStats computes average score accurately', () => {
  const emptyStats = calculateReviewStats([]);
  assert.equal(emptyStats.totalCount, 0);
  assert.equal(emptyStats.averageRating, 0);

  const stats = calculateReviewStats([
    {
      id: 'r1',
      userId: 'u1',
      userName: 'Adi',
      userPhoto: '',
      rating: 5,
      tags: ['Respon cepat'],
      comment: 'Sangat cepat sampai lokasi.',
      createdAtMs: 1,
    },
    {
      id: 'r2',
      userId: 'u2',
      userName: 'Budi',
      userPhoto: '',
      rating: 4,
      tags: ['Driver ramah'],
      comment: 'Pelayanan rapi dan aman.',
      createdAtMs: 2,
    },
  ]);
  assert.equal(stats.totalCount, 2);
  assert.equal(stats.averageRating, 4.5);
});
