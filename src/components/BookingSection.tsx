import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  ExternalLink,
  MapPin,
  MessageSquare,
  Phone,
  PhoneCall,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import { LocationMapPicker } from './LocationMapPicker';
import {
  LIMITS,
  TELEPON_DARURAT,
  TELEPON_DARURAT_DISPLAY,
} from '../config/constants';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  buildWhatsAppDispatchUrl,
  calculatePriceBreakdown,
  CITY_AREAS,
  formatRupiah,
  getGoogleMapsUrl,
  getTargetWhatsAppNumber,
  TRUCK_TYPES,
  validateOrderInput,
  VEHICLE_CONDITIONS,
  type CityArea,
  type Coordinates,
  type OrderSummary,
  type TruckType,
  type VehicleCondition,
} from '../utils/towing';

export type BookingStep = 'form' | 'estimate' | 'confirmed';

interface BookingSectionProps {
  user: User | null;
  step: BookingStep;
  onStepChange: (nextStep: BookingStep) => void;
  onRequireSignIn: () => Promise<User | null>;
  mapsEnabled?: boolean;
}

export function BookingSection({
  user,
  step,
  onStepChange,
  onRequireSignIn,
  mapsEnabled = false,
}: BookingSectionProps) {
  const [cityArea, setCityArea] = useState<CityArea>('Malang Raya');
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupCoords, setPickupCoords] = useState<Coordinates | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [dropoffAddress, setDropoffAddress] = useState('');
  const [dropoffCoords, setDropoffCoords] = useState<Coordinates | null>(null);
  const [distanceKm, setDistanceKm] = useState<number>(8);
  const [distanceCustomized, setDistanceCustomized] = useState(false);

  const [truckType, setTruckType] = useState<TruckType>('Towing Hidrolik (Low-Angle)');
  const [vehicleCondition, setVehicleCondition] = useState<VehicleCondition>(
    'Normal / Bisa Didorong',
  );
  const [vehicleDetail, setVehicleDetail] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [notes, setNotes] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formValidationBanner, setFormValidationBanner] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [orderSummary, setOrderSummary] = useState<OrderSummary | null>(null);

  const breakdown = calculatePriceBreakdown(cityArea, distanceKm, vehicleCondition);

  const isAutoCoordLabel = (text: string) =>
    text.trim().startsWith('Koordinat GPS (') || text.trim().startsWith('Pin Peta (');

  const handleSelectPointFromMap = (
    target: 'pickup' | 'dropoff',
    coords: Coordinates,
    addressLabel: string,
    isFromSearch: boolean,
  ) => {
    if (target === 'pickup') {
      setPickupCoords(coords);
      if (isFromSearch || !pickupAddress.trim() || isAutoCoordLabel(pickupAddress)) {
        setPickupAddress(addressLabel);
        setFieldErrors((prev) => {
          if (!prev.pickupAddress) return prev;
          const next = { ...prev };
          delete next.pickupAddress;
          return next;
        });
      }
    } else {
      setDropoffCoords(coords);
      if (isFromSearch || !dropoffAddress.trim() || isAutoCoordLabel(dropoffAddress)) {
        setDropoffAddress(addressLabel);
        setFieldErrors((prev) => {
          if (!prev.dropoffAddress) return prev;
          const next = { ...prev };
          delete next.dropoffAddress;
          return next;
        });
      }
    }
  };

  const handleRouteDistanceKm = (km: number) => {
    setDistanceCustomized(true);
    setDistanceKm(km);
  };

  const handleSelectArea = (area: CityArea, defaultKm: number) => {
    setCityArea(area);
    if (!distanceCustomized) {
      setDistanceKm(defaultKm);
    }
  };

  const handleUseGps = () => {
    setGpsError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Perangkat atau browser Anda tidak mendukung layanan GPS.');
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords: Coordinates = {
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        };
        setPickupCoords(coords);
        setGpsLoading(false);
        if (!pickupAddress.trim()) {
          setPickupAddress(
            `Koordinat GPS (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)})`,
          );
          setFieldErrors((prev) => {
            const next = { ...prev };
            delete next.pickupAddress;
            return next;
          });
        }
      },
      (error) => {
        setGpsLoading(false);
        if (error.code === error.PERMISSION_DENIED) {
          setGpsError(
            'Izin akses lokasi GPS ditolak. Aktifkan izin lokasi di browser atau ketik alamat secara manual.',
          );
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          setGpsError('Sinyal lokasi GPS tidak tersedia saat ini. Silakan isi alamat manual.');
        } else if (error.code === error.TIMEOUT) {
          setGpsError('Pengambilan titik GPS melewati batas waktu. Coba lagi atau isi manual.');
        } else {
          setGpsError('Gagal mengambil koordinat GPS. Silakan isi alamat jemput manual.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  };

  const handleProceedToEstimate = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormValidationBanner(null);
    setSubmitError(null);

    const draft = {
      userPhone,
      cityArea,
      pickupAddress,
      pickupCoords,
      dropoffAddress,
      dropoffCoords,
      distanceKm,
      truckType,
      vehicleCondition,
      vehicleDetail,
      notes,
    };

    const errors = validateOrderInput(draft);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setFormValidationBanner(
        'Lengkapi kolom wajib yang masih belum valid sebelum melihat rincian estimasi biaya.',
      );
      return;
    }

    onStepChange('estimate');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleConfirmAndDispatch = async () => {
    setSubmitError(null);

    const draft = {
      userPhone,
      cityArea,
      pickupAddress,
      pickupCoords,
      dropoffAddress,
      dropoffCoords,
      distanceKm,
      truckType,
      vehicleCondition,
      vehicleDetail,
      notes,
    };

    const errors = validateOrderInput(draft);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      onStepChange('form');
      return;
    }

    let activeUser = user;
    if (!activeUser) {
      activeUser = await onRequireSignIn();
      if (!activeUser) {
        return;
      }
    }

    const userEmail = activeUser.email;
    const userName = activeUser.displayName || userEmail?.split('@')[0] || 'Pelanggan LowKey';
    if (!userEmail) {
      setSubmitError('Akun Google Anda belum memiliki alamat email yang terverifikasi.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        userId: activeUser.uid,
        userEmail,
        userName,
        userPhone: userPhone.trim(),
        cityArea,
        pickupAddress: pickupAddress.trim(),
        pickupCoords: pickupCoords
          ? { lat: pickupCoords.lat, lng: pickupCoords.lng }
          : null,
        dropoffAddress: dropoffAddress.trim(),
        dropoffCoords: dropoffCoords
          ? { lat: dropoffCoords.lat, lng: dropoffCoords.lng }
          : null,
        distanceKm: Math.round(distanceKm),
        truckType,
        vehicleCondition,
        vehicleDetail: vehicleDetail.trim(),
        notes: notes.trim(),
        estimatedPrice: breakdown.totalPrice,
        status: 'pending' as const,
        createdAt: serverTimestamp(),
      };

      let docRefId = '';
      try {
        const docRef = await addDoc(collection(db, 'orders'), payload);
        docRefId = docRef.id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'orders');
      }

      const whatsappUrl = buildWhatsAppDispatchUrl({
        userName,
        userEmail,
        order: draft,
        totalPrice: breakdown.totalPrice,
      });

      const summary: OrderSummary = {
        ...draft,
        id: docRefId,
        userName,
        userEmail,
        estimatedPrice: breakdown.totalPrice,
        breakdown,
        whatsappUrl,
        targetWaNumber: getTargetWhatsAppNumber(cityArea),
        createdAtLabel: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };

      setOrderSummary(summary);
      onStepChange('confirmed');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }

      const anchor = document.createElement('a');
      anchor.href = whatsappUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.click();
    } catch (err) {
      setSubmitError(
        err instanceof Error && err.message.startsWith('{')
          ? 'Gagal menyimpan pesanan karena izin database. Pastikan Anda login dengan Gmail terverifikasi.'
          : 'Gagal memproses pesanan. Silakan coba lagi atau hubungi Telepon Darurat.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartNewOrder = () => {
    setOrderSummary(null);
    setSubmitError(null);
    onStepChange('form');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // ============================================================================
  // HALAMAN 3: KONFIRMASI PESANAN & DISPATCH WHATSAPP
  // ============================================================================
  if (step === 'confirmed' && orderSummary) {
    return (
      <section id="pemesanan" className="pt-8 sm:pt-12 pb-12">
        <div className="max-w-3xl mx-auto space-y-6">
          <div
            role="region"
            aria-label="Ringkasan Pesanan Terkirim"
            className="rounded-2xl border-2 border-[#0A0A0A] dark:border-[#FFFFFF] bg-[#F5F5F5] dark:bg-[#171717] p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-7 h-7 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-xs font-medium text-[#525252] dark:text-[#A3A3A3]">
                    Pesanan Tercatat
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">
                    Unit Siap Meluncur
                  </h1>
                  <p className="text-xs text-[#525252] dark:text-[#A3A3A3] mt-1 font-mono-tabular">
                    ID #{orderSummary.id.slice(0, 8)} · Pukul {orderSummary.createdAtLabel} WIB · Status: Pending
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleStartNewOrder}
                className="min-h-[48px] px-4 rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-sm font-semibold self-start sm:self-auto cursor-pointer"
              >
                Buat Pesanan Baru
              </button>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-[#E5E5E5] dark:border-[#262626] text-sm">
              <div>
                <dt className="text-xs text-[#525252] dark:text-[#A3A3A3]">Area &amp; Armada</dt>
                <dd className="font-semibold mt-1">{orderSummary.cityArea}</dd>
                <dd className="text-xs text-[#525252] dark:text-[#A3A3A3] mt-0.5">
                  {orderSummary.truckType}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#525252] dark:text-[#A3A3A3]">Kendaraan &amp; Kondisi</dt>
                <dd className="font-semibold mt-1">{orderSummary.vehicleDetail}</dd>
                <dd className="text-xs text-[#525252] dark:text-[#A3A3A3] mt-0.5">
                  {orderSummary.vehicleCondition}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#525252] dark:text-[#A3A3A3]">Titik Jemput</dt>
                <dd className="font-semibold mt-1">{orderSummary.pickupAddress}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#525252] dark:text-[#A3A3A3]">
                  Tujuan ({orderSummary.distanceKm} km)
                </dt>
                <dd className="font-semibold mt-1">{orderSummary.dropoffAddress}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#525252] dark:text-[#A3A3A3]">No. HP Pemesan</dt>
                <dd className="font-semibold font-mono-tabular mt-1">{orderSummary.userPhone}</dd>
              </div>
            </dl>

            <div className="pt-4 border-t border-[#E5E5E5] dark:border-[#262626] flex items-baseline justify-between gap-4">
              <span className="text-sm font-semibold">Total Estimasi Tarif</span>
              <span className="text-2xl sm:text-3xl font-extrabold font-mono-tabular">
                {formatRupiah(orderSummary.estimatedPrice)}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <a
                href={orderSummary.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#0A0A0A] text-[#FFFFFF] dark:bg-[#FFFFFF] dark:text-[#0A0A0A] font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
              >
                <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Buka WhatsApp Admin Sekarang</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </a>
              <a
                href={`tel:${TELEPON_DARURAT}`}
                className="min-h-[48px] px-5 rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#0A0A0A] font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-85 transition-opacity"
              >
                <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Telepon Darurat ({TELEPON_DARURAT_DISPLAY})</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // ============================================================================
  // HALAMAN 2: RINCIAN ESTIMASI BIAYA (SETELAH PENGISIAN FORM)
  // ============================================================================
  if (step === 'estimate') {
    return (
      <section id="estimasi" className="pt-8 sm:pt-12 pb-16">
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onStepChange('form')}
              className="min-h-[48px] px-4 rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#F5F5F5] dark:bg-[#171717] text-sm font-semibold inline-flex items-center gap-2 hover:border-[#0A0A0A] dark:hover:border-[#FFFFFF] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Kembali Ubah Data</span>
            </button>
            <p className="text-xs font-medium text-[#525252] dark:text-[#A3A3A3] pt-2">
              Langkah 2 dari 2 · Konfirmasi Tarif &amp; Dispatch
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-balance">
              Rincian Estimasi Biaya
            </h1>
          </div>

          <a
            href={`tel:${TELEPON_DARURAT}`}
            className="min-h-[48px] px-5 rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#F5F5F5] dark:bg-[#171717] text-[#0A0A0A] dark:text-[#FFFFFF] font-semibold text-sm inline-flex items-center justify-center gap-2.5 hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Darurat 24 Jam · {TELEPON_DARURAT_DISPLAY}</span>
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Ringkasan Data Pesanan */}
          <div className="lg:col-span-7 rounded-2xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-4 border-b border-[#E5E5E5] dark:border-[#262626] pb-4">
              <h2 className="text-lg font-bold tracking-tight">Ringkasan Data Penjemputan</h2>
              <button
                type="button"
                onClick={() => onStepChange('form')}
                className="min-h-[48px] px-3 text-xs font-semibold underline underline-offset-4 cursor-pointer"
              >
                Edit Form
              </button>
            </div>

            <dl className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <dt className="text-xs text-[#525252] dark:text-[#A3A3A3]">Area Operasional</dt>
                  <dd className="font-semibold mt-1">{cityArea}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#525252] dark:text-[#A3A3A3]">Estimasi Jarak</dt>
                  <dd className="font-semibold font-mono-tabular mt-1">{Math.round(distanceKm)} km</dd>
                </div>
              </div>

              <div>
                <dt className="text-xs text-[#525252] dark:text-[#A3A3A3]">Titik Jemput</dt>
                <dd className="font-semibold mt-1">{pickupAddress.trim()}</dd>
                {pickupCoords && (
                  <dd className="mt-1.5 flex items-center gap-2 text-xs font-mono-tabular">
                    <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {pickupCoords.lat.toFixed(6)}, {pickupCoords.lng.toFixed(6)}
                    </span>
                    <a
                      href={getGoogleMapsUrl(pickupCoords)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-4 font-sans font-semibold inline-flex items-center gap-1"
                    >
                      <span>Maps</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </dd>
                )}
              </div>

              <div>
                <dt className="text-xs text-[#525252] dark:text-[#A3A3A3]">Alamat Tujuan / Bengkel</dt>
                <dd className="font-semibold mt-1">{dropoffAddress.trim()}</dd>
                {dropoffCoords && (
                  <dd className="mt-1.5 flex items-center gap-2 text-xs font-mono-tabular">
                    <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {dropoffCoords.lat.toFixed(6)}, {dropoffCoords.lng.toFixed(6)}
                    </span>
                    <a
                      href={getGoogleMapsUrl(dropoffCoords)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-4 font-sans font-semibold inline-flex items-center gap-1"
                    >
                      <span>Maps</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </dd>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E5E5E5] dark:border-[#262626]">
                <div>
                  <dt className="text-xs text-[#525252] dark:text-[#A3A3A3]">Armada Dipilih</dt>
                  <dd className="font-semibold mt-1">{truckType}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#525252] dark:text-[#A3A3A3]">Kondisi Kendaraan</dt>
                  <dd className="font-semibold mt-1">{vehicleCondition}</dd>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <dt className="text-xs text-[#525252] dark:text-[#A3A3A3]">Detail Kendaraan</dt>
                  <dd className="font-semibold mt-1">{vehicleDetail.trim()}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#525252] dark:text-[#A3A3A3]">No. HP / WhatsApp</dt>
                  <dd className="font-semibold font-mono-tabular mt-1">{userPhone.trim()}</dd>
                </div>
              </div>

              {notes.trim() && (
                <div>
                  <dt className="text-xs text-[#525252] dark:text-[#A3A3A3]">Catatan Lokasi</dt>
                  <dd className="font-medium mt-1">{notes.trim()}</dd>
                </div>
              )}
            </dl>
          </div>

          {/* Kartu Rincian Harga & Tombol Panggil LowKey */}
          <aside className="lg:col-span-5">
            <div className="rounded-2xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626] p-5 sm:p-6 space-y-5">
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#525252] dark:text-[#A3A3A3]">
                  Kalkulator Tarif Transparan
                </p>
                <h2 className="text-xl font-bold tracking-tight">Rincian Tarif LowKey</h2>
              </div>

              <dl className="space-y-3 text-sm pt-2 border-t border-[#E5E5E5] dark:border-[#262626]">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-[#525252] dark:text-[#A3A3A3]">
                    {cityArea === 'Antar-Kota (Malang ↔ Surabaya)'
                      ? 'Tarif Dasar Antar-Kota (0–10 km)'
                      : 'Tarif Dasar Dalam Kota (0–10 km)'}
                  </dt>
                  <dd className="font-semibold font-mono-tabular whitespace-nowrap">
                    {formatRupiah(breakdown.baseFare)}
                  </dd>
                </div>

                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-[#525252] dark:text-[#A3A3A3]">
                    Jarak Tambahan ({breakdown.extraKm} km × Rp 15.000)
                  </dt>
                  <dd className="font-semibold font-mono-tabular whitespace-nowrap">
                    {formatRupiah(breakdown.extraDistanceFare)}
                  </dd>
                </div>

                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-[#525252] dark:text-[#A3A3A3]">
                    {breakdown.equipmentLabel ? breakdown.equipmentLabel : 'Alat Bantu Tambahan'}
                  </dt>
                  <dd className="font-semibold font-mono-tabular whitespace-nowrap">
                    {formatRupiah(breakdown.equipmentFee)}
                  </dd>
                </div>
              </dl>

              <div className="pt-4 border-t border-[#E5E5E5] dark:border-[#262626] space-y-2">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-sm font-semibold">Total Estimasi Biaya</span>
                  <span
                    data-testid="total-estimated-price"
                    className="text-2xl sm:text-3xl font-extrabold font-mono-tabular tracking-tight"
                  >
                    {formatRupiah(breakdown.totalPrice)}
                  </span>
                </div>
                <p className="text-xs text-[#525252] dark:text-[#A3A3A3] leading-relaxed">
                  Biaya tol (jika melewati ruas tol) menyesuaikan rute aktual.
                </p>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#0A0A0A] dark:border-[#FFFFFF] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3.5 py-3 text-xs font-medium flex items-start gap-2"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    void handleConfirmAndDispatch();
                  }}
                  className="w-full min-h-[48px] px-5 py-3.5 rounded-xl bg-[#0A0A0A] text-[#FFFFFF] dark:bg-[#FFFFFF] dark:text-[#0A0A0A] font-bold text-base hover:opacity-90 disabled:opacity-60 transition-opacity flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>
                    {submitting
                      ? 'Memproses Pesanan...'
                      : user
                        ? 'Panggil LowKey Sekarang'
                        : 'Masuk Gmail & Panggil LowKey'}
                  </span>
                </button>

                <p className="text-xs text-center text-[#525252] dark:text-[#A3A3A3]">
                  {user
                    ? `Terhubung sebagai ${user.email}`
                    : 'Login akun Google/Gmail diperlukan saat mengirim pesanan untuk keamanan dispatch.'}
                </p>
              </div>
            </div>
          </aside>
        </div>
      </section>
    );
  }

  // ============================================================================
  // HALAMAN 1: PENGISIAN FORM PEMESANAN
  // ============================================================================
  return (
    <section id="pemesanan" className="pt-8 sm:pt-12 pb-12 border-b border-[#E5E5E5] dark:border-[#262626]">
      <div className="mb-8 sm:mb-10 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs sm:text-sm font-medium text-[#525252] dark:text-[#A3A3A3]">
            Malang Raya · Surabaya Raya · Antar-Kota 24 Jam
          </p>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.1] text-balance">
            Towing darurat cepat anti ribet.
          </h1>
          <p className="text-base text-[#525252] dark:text-[#A3A3A3] leading-relaxed max-w-xl">
            Layanan towing flatbed dan hidrolik low-angle khusus mobil standar hingga ceper. Isi data
            lokasi di bawah untuk melihat rincian estimasi biaya secara transparan.
          </p>
        </div>

        <a
          href={`tel:${TELEPON_DARURAT}`}
          className="min-h-[48px] px-5 rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#F5F5F5] dark:bg-[#171717] text-[#0A0A0A] dark:text-[#FFFFFF] font-semibold text-sm inline-flex items-center justify-center gap-2.5 hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 self-start lg:self-auto"
        >
          <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Darurat 24 Jam · {TELEPON_DARURAT_DISPLAY}</span>
        </a>
      </div>

      <form onSubmit={handleProceedToEstimate} noValidate className="max-w-3xl space-y-8">
        {/* 1. Area Operasional & Titik Jemput */}
        <fieldset className="space-y-4">
          <legend className="text-lg font-bold tracking-tight">
            01. Area Operasional &amp; Titik Jemput
          </legend>

          <div
            className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
            role="group"
            aria-label="Pilih Area Operasional"
          >
            {CITY_AREAS.map((area) => {
              const active = cityArea === area.value;
              return (
                <button
                  key={area.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectArea(area.value, area.defaultKm)}
                  className={`min-h-[48px] p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0A0A0A] text-[#FFFFFF] border-[#0A0A0A] dark:bg-[#FFFFFF] dark:text-[#0A0A0A] dark:border-[#FFFFFF]'
                      : 'bg-[#F5F5F5] text-[#0A0A0A] border-[#E5E5E5] dark:bg-[#171717] dark:text-[#FFFFFF] dark:border-[#262626] hover:border-[#0A0A0A] dark:hover:border-[#FFFFFF]'
                  }`}
                >
                  <div className="text-sm font-bold leading-snug">{area.label}</div>
                  <div
                    className={`text-xs mt-1 leading-snug ${
                      active
                        ? 'text-[#E5E5E5] dark:text-[#525252]'
                        : 'text-[#525252] dark:text-[#A3A3A3]'
                    }`}
                  >
                    {area.coverage}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleUseGps}
              disabled={gpsLoading}
              className="w-full min-h-[48px] px-4 rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#F5F5F5] dark:bg-[#171717] font-semibold text-sm flex items-center justify-center gap-2 hover:border-[#0A0A0A] dark:hover:border-[#FFFFFF] transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Crosshair className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{gpsLoading ? 'Mengambil Koordinat GPS...' : 'Gunakan GPS Saat Ini'}</span>
            </button>

            {gpsError && (
              <p
                role="alert"
                className="text-xs font-medium text-[#0A0A0A] dark:text-[#FFFFFF] bg-[#F5F5F5] dark:bg-[#171717] border border-[#0A0A0A] dark:border-[#FFFFFF] rounded-xl px-3.5 py-2.5 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{gpsError}</span>
              </p>
            )}

            {mapsEnabled && (
              <LocationMapPicker
                cityArea={cityArea}
                pickupCoords={pickupCoords}
                dropoffCoords={dropoffCoords}
                onSelectPoint={handleSelectPointFromMap}
                onRouteDistanceKm={handleRouteDistanceKm}
              />
            )}

            {(pickupCoords || dropoffCoords) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {pickupCoords && (
                  <div className="rounded-xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-mono-tabular">
                      <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        Jemput: {pickupCoords.lat.toFixed(5)}, {pickupCoords.lng.toFixed(5)}
                      </span>
                    </div>
                    <a
                      href={getGoogleMapsUrl(pickupCoords)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold underline underline-offset-4 inline-flex items-center gap-1"
                    >
                      <span>Maps</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>
                )}
                {dropoffCoords && (
                  <div className="rounded-xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-mono-tabular">
                      <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        Tujuan: {dropoffCoords.lat.toFixed(5)}, {dropoffCoords.lng.toFixed(5)}
                      </span>
                    </div>
                    <a
                      href={getGoogleMapsUrl(dropoffCoords)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold underline underline-offset-4 inline-flex items-center gap-1"
                    >
                      <span>Maps</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="pickupAddress" className="block text-sm font-semibold mb-1.5">
                Alamat Titik Jemput
              </label>
              <input
                id="pickupAddress"
                type="text"
                value={pickupAddress}
                onChange={(e) => {
                  setPickupAddress(e.target.value);
                  if (fieldErrors.pickupAddress) {
                    setFieldErrors((prev) => ({ ...prev, pickupAddress: '' }));
                  }
                }}
                maxLength={LIMITS.MAX_ADDRESS_LEN}
                placeholder="Contoh: Jl. Soekarno Hatta No. 45, Lowokwaru, Malang"
                aria-invalid={Boolean(fieldErrors.pickupAddress)}
                className={`w-full min-h-[48px] px-4 rounded-xl bg-[#F5F5F5] dark:bg-[#171717] border text-sm placeholder:text-[#525252] dark:placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#FFFFFF] ${
                  fieldErrors.pickupAddress
                    ? 'border-[#0A0A0A] dark:border-[#FFFFFF]'
                    : 'border-[#E5E5E5] dark:border-[#262626]'
                }`}
              />
              {fieldErrors.pickupAddress && (
                <p className="text-xs font-semibold mt-1.5 flex items-center gap-1.5 text-[#0A0A0A] dark:text-[#FFFFFF]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.pickupAddress}</span>
                </p>
              )}
            </div>

            <div>
              <label htmlFor="dropoffAddress" className="block text-sm font-semibold mb-1.5">
                Alamat Tujuan / Bengkel
              </label>
              <input
                id="dropoffAddress"
                type="text"
                value={dropoffAddress}
                onChange={(e) => {
                  setDropoffAddress(e.target.value);
                  if (fieldErrors.dropoffAddress) {
                    setFieldErrors((prev) => ({ ...prev, dropoffAddress: '' }));
                  }
                }}
                maxLength={LIMITS.MAX_ADDRESS_LEN}
                placeholder="Contoh: Bengkel Auto2000 Sutoyo Malang / Surabaya Barat"
                aria-invalid={Boolean(fieldErrors.dropoffAddress)}
                className={`w-full min-h-[48px] px-4 rounded-xl bg-[#F5F5F5] dark:bg-[#171717] border text-sm placeholder:text-[#525252] dark:placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#FFFFFF] ${
                  fieldErrors.dropoffAddress
                    ? 'border-[#0A0A0A] dark:border-[#FFFFFF]'
                    : 'border-[#E5E5E5] dark:border-[#262626]'
                }`}
              />
              {fieldErrors.dropoffAddress && (
                <p className="text-xs font-semibold mt-1.5 flex items-center gap-1.5 text-[#0A0A0A] dark:text-[#FFFFFF]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.dropoffAddress}</span>
                </p>
              )}
            </div>

            <div className="rounded-xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626] p-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="distanceKm" className="text-sm font-semibold">
                  Estimasi Jarak Towing
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="distanceKmNumber"
                    aria-label="Input jarak kilometer"
                    type="number"
                    min={LIMITS.MIN_DISTANCE_KM}
                    max={LIMITS.MAX_DISTANCE_KM}
                    value={distanceKm}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setDistanceCustomized(true);
                      setDistanceKm(
                        Number.isNaN(val)
                          ? LIMITS.MIN_DISTANCE_KM
                          : Math.min(LIMITS.MAX_DISTANCE_KM, Math.max(1, val)),
                      );
                    }}
                    className="w-20 min-h-[48px] px-3 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E5E5E5] dark:border-[#262626] text-right font-mono-tabular text-sm font-bold"
                  />
                  <span className="text-sm font-semibold text-[#525252] dark:text-[#A3A3A3]">
                    km
                  </span>
                </div>
              </div>
              <input
                id="distanceKm"
                type="range"
                min={LIMITS.MIN_DISTANCE_KM}
                max={150}
                value={Math.min(150, distanceKm)}
                onChange={(e) => {
                  setDistanceCustomized(true);
                  setDistanceKm(Number(e.target.value));
                }}
                className="w-full h-2 accent-[#0A0A0A] dark:accent-[#FFFFFF] cursor-pointer"
              />
              <div className="flex justify-between text-xs text-[#525252] dark:text-[#A3A3A3] font-mono-tabular">
                <span>1 km</span>
                <span>10 km (Tarif Dasar)</span>
                <span>150+ km</span>
              </div>
            </div>
          </div>
        </fieldset>

        {/* 2. Pilihan Armada Towing */}
        <fieldset className="space-y-3 pt-4 border-t border-[#E5E5E5] dark:border-[#262626]">
          <legend className="text-lg font-bold tracking-tight">
            02. Pilihan Armada Towing
          </legend>
          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-3"
            role="group"
            aria-label="Pilih Jenis Armada"
          >
            {TRUCK_TYPES.map((truck) => {
              const active = truckType === truck.value;
              return (
                <button
                  key={truck.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTruckType(truck.value)}
                  className={`min-h-[48px] p-4 rounded-2xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                    active
                      ? 'bg-[#0A0A0A] text-[#FFFFFF] border-[#0A0A0A] dark:bg-[#FFFFFF] dark:text-[#0A0A0A] dark:border-[#FFFFFF]'
                      : 'bg-[#F5F5F5] text-[#0A0A0A] border-[#E5E5E5] dark:bg-[#171717] dark:text-[#FFFFFF] dark:border-[#262626] hover:border-[#0A0A0A] dark:hover:border-[#FFFFFF]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium opacity-80">{truck.badge}</span>
                    <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-sm font-bold">{truck.title}</div>
                    <p
                      className={`text-xs mt-1 leading-relaxed ${
                        active
                          ? 'text-[#E5E5E5] dark:text-[#525252]'
                          : 'text-[#525252] dark:text-[#A3A3A3]'
                      }`}
                    >
                      {truck.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* 3. Kondisi Kendaraan */}
        <fieldset className="space-y-3 pt-4 border-t border-[#E5E5E5] dark:border-[#262626]">
          <legend className="text-lg font-bold tracking-tight">
            03. Kondisi Kendaraan (Wajib Dipilih)
          </legend>
          <div className="space-y-2.5" role="group" aria-label="Pilih Kondisi Kendaraan">
            {VEHICLE_CONDITIONS.map((cond) => {
              const active = vehicleCondition === cond.value;
              return (
                <button
                  key={cond.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setVehicleCondition(cond.value)}
                  className={`w-full min-h-[48px] px-4 py-3.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-4 cursor-pointer ${
                    active
                      ? 'bg-[#0A0A0A] text-[#FFFFFF] border-[#0A0A0A] dark:bg-[#FFFFFF] dark:text-[#0A0A0A] dark:border-[#FFFFFF]'
                      : 'bg-[#F5F5F5] text-[#0A0A0A] border-[#E5E5E5] dark:bg-[#171717] dark:text-[#FFFFFF] dark:border-[#262626] hover:border-[#0A0A0A] dark:hover:border-[#FFFFFF]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold">{cond.label}</div>
                    <div
                      className={`text-xs mt-0.5 ${
                        active
                          ? 'text-[#E5E5E5] dark:text-[#525252]'
                          : 'text-[#525252] dark:text-[#A3A3A3]'
                      }`}
                    >
                      {cond.equipmentNote}
                    </div>
                  </div>
                  <span className="text-sm font-bold font-mono-tabular whitespace-nowrap shrink-0">
                    {cond.fee === 0 ? '+Rp 0' : `+${formatRupiah(cond.fee)}`}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* 4. Detail Kendaraan, Nomor HP & Catatan */}
        <fieldset className="space-y-4 pt-4 border-t border-[#E5E5E5] dark:border-[#262626]">
          <legend className="text-lg font-bold tracking-tight">
            04. Detail Kendaraan &amp; Kontak Pemesan
          </legend>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="vehicleDetail" className="block text-sm font-semibold mb-1.5">
                Merek / Tipe &amp; Nomor Polisi
              </label>
              <input
                id="vehicleDetail"
                type="text"
                value={vehicleDetail}
                onChange={(e) => {
                  setVehicleDetail(e.target.value);
                  if (fieldErrors.vehicleDetail) {
                    setFieldErrors((prev) => ({ ...prev, vehicleDetail: '' }));
                  }
                }}
                maxLength={LIMITS.MAX_VEHICLE_LEN}
                placeholder="Contoh: Honda Civic Turbo - N 1234 AB"
                aria-invalid={Boolean(fieldErrors.vehicleDetail)}
                className={`w-full min-h-[48px] px-4 rounded-xl bg-[#F5F5F5] dark:bg-[#171717] border text-sm placeholder:text-[#525252] dark:placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#FFFFFF] ${
                  fieldErrors.vehicleDetail
                    ? 'border-[#0A0A0A] dark:border-[#FFFFFF]'
                    : 'border-[#E5E5E5] dark:border-[#262626]'
                }`}
              />
              {fieldErrors.vehicleDetail && (
                <p className="text-xs font-semibold mt-1.5 flex items-center gap-1.5 text-[#0A0A0A] dark:text-[#FFFFFF]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.vehicleDetail}</span>
                </p>
              )}
            </div>

            <div>
              <label htmlFor="userPhone" className="block text-sm font-semibold mb-1.5">
                Nomor HP / WhatsApp Pemesan
              </label>
              <div className="relative flex items-center">
                <Phone
                  className="w-4 h-4 absolute left-3.5 text-[#525252] dark:text-[#A3A3A3] pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="userPhone"
                  type="tel"
                  autoComplete="tel"
                  value={userPhone}
                  onChange={(e) => {
                    setUserPhone(e.target.value);
                    if (fieldErrors.userPhone) {
                      setFieldErrors((prev) => ({ ...prev, userPhone: '' }));
                    }
                  }}
                  maxLength={LIMITS.MAX_PHONE_LEN}
                  placeholder="Contoh: 082142693705"
                  aria-invalid={Boolean(fieldErrors.userPhone)}
                  className={`w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#F5F5F5] dark:bg-[#171717] border text-sm font-mono-tabular placeholder:font-sans placeholder:text-[#525252] dark:placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#FFFFFF] ${
                    fieldErrors.userPhone
                      ? 'border-[#0A0A0A] dark:border-[#FFFFFF]'
                      : 'border-[#E5E5E5] dark:border-[#262626]'
                  }`}
                />
              </div>
              {fieldErrors.userPhone && (
                <p className="text-xs font-semibold mt-1.5 flex items-center gap-1.5 text-[#0A0A0A] dark:text-[#FFFFFF]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.userPhone}</span>
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="orderNotes" className="block text-sm font-semibold mb-1.5">
              Catatan Lokasi / Akses Jalan (Opsional)
            </label>
            <textarea
              id="orderNotes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={LIMITS.MAX_NOTES_LEN}
              placeholder="Misal: KM 76 Tol Pandaan–Malang arah selatan, atau akses basement ketinggian 2.1m"
              className="w-full px-4 py-3 rounded-xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626] text-sm placeholder:text-[#525252] dark:placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#FFFFFF]"
            />
          </div>
        </fieldset>

        {formValidationBanner && (
          <div
            role="alert"
            className="rounded-xl border border-[#0A0A0A] dark:border-[#FFFFFF] bg-[#F5F5F5] dark:bg-[#171717] px-4 py-3 text-xs font-medium flex items-start gap-2"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{formValidationBanner}</span>
          </div>
        )}

        <div className="pt-2">
          <button
            type="submit"
            className="w-full min-h-[48px] px-6 py-3.5 rounded-xl bg-[#0A0A0A] text-[#FFFFFF] dark:bg-[#FFFFFF] dark:text-[#0A0A0A] font-bold text-base hover:opacity-90 transition-opacity flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Lihat Rincian Estimasi Biaya</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </form>
    </section>
  );
}
