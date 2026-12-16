/// <reference types="google.maps" />
// Uses @vis.gl/react-google-maps with Places API (New) and Routes API SDK wrappers
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  ColorScheme,
  Map as GoogleMapCanvas,
  Pin,
  useMap,
  useMapsLibrary,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation, Route, Search, X } from 'lucide-react';
import type { CityArea, Coordinates } from '../utils/towing';

type PinTarget = 'pickup' | 'dropoff';

interface LocationMapPickerProps {
  cityArea: CityArea;
  pickupCoords: Coordinates | null;
  dropoffCoords: Coordinates | null;
  onSelectPoint: (
    target: PinTarget,
    coords: Coordinates,
    addressLabel: string,
    isFromSearch: boolean,
  ) => void;
  onRouteDistanceKm: (km: number) => void;
}

const AREA_VIEWPORTS: Record<CityArea, { center: Coordinates; zoom: number }> = {
  'Malang Raya': {
    center: { lat: -7.96662, lng: 112.632632 },
    zoom: 12,
  },
  'Surabaya Raya': {
    center: { lat: -7.257472, lng: 112.752088 },
    zoom: 12,
  },
  'Antar-Kota (Malang ↔ Surabaya)': {
    center: { lat: -7.61, lng: 112.71 },
    zoom: 9,
  },
};

function isQuotaError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'object' && err !== null
        ? JSON.stringify(err)
        : String(err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('429')
  );
}

function usePrefersDarkTheme(): boolean {
  const [isDark, setIsDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (e: MediaQueryListEvent) => setIsDark(e.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  return isDark;
}

interface UseAutocompleteReturn {
  suggestions: google.maps.places.AutocompleteSuggestion[];
  isLoading: boolean;
  error: Error | null;
  retry: () => void;
  resetSession: () => void;
}

function usePlacesAutocompleteSuggestions(
  inputString: string,
  biasCenter: Coordinates,
): UseAutocompleteReturn {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputString.trim();
  const biasLat = biasCenter.lat;
  const biasLng = biasCenter.lng;

  useEffect(() => {
    if (!placesLib) return;

    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${biasLat},${biasLng}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompleteRequest = {
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        includedRegionCodes: ['id'],
        language: 'id',
        region: 'id',
        locationBias: {
          center: { lat: biasLat, lng: biasLng },
          radius: 50000,
        },
      };

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setError(err instanceof Error ? err : new Error(String(err)));
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed) {
        if (lastFetchedKeyRef.current === requestKey) {
          lastFetchedKeyRef.current = null;
        }
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, biasLat, biasLng, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setError(null);
    setSuggestions([]);
    setIsLoading(false);
  }, []);

  return {
    suggestions,
    isLoading,
    error,
    retry,
    resetSession,
  };
}

function MapViewportSync({
  cityArea,
  pickupCoords,
  dropoffCoords,
}: {
  cityArea: CityArea;
  pickupCoords: Coordinates | null;
  dropoffCoords: Coordinates | null;
}) {
  const map = useMap();
  const prevAreaRef = useRef<CityArea>(cityArea);
  const prevPickupKeyRef = useRef<string | null>(null);
  const prevDropoffKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!map) return;
    if (prevAreaRef.current !== cityArea) {
      prevAreaRef.current = cityArea;
      if (!pickupCoords && !dropoffCoords) {
        const vp = AREA_VIEWPORTS[cityArea];
        map.panTo(vp.center);
        map.setZoom(vp.zoom);
      }
    }
  }, [map, cityArea, pickupCoords, dropoffCoords]);

  useEffect(() => {
    if (!map || !pickupCoords) return;
    const key = `${pickupCoords.lat},${pickupCoords.lng}`;
    if (prevPickupKeyRef.current !== key) {
      prevPickupKeyRef.current = key;
      if (!dropoffCoords) {
        map.panTo(pickupCoords);
        if ((map.getZoom() ?? 12) < 14) {
          map.setZoom(14);
        }
      }
    }
  }, [map, pickupCoords, dropoffCoords]);

  useEffect(() => {
    if (!map || !dropoffCoords) return;
    const key = `${dropoffCoords.lat},${dropoffCoords.lng}`;
    if (prevDropoffKeyRef.current !== key) {
      prevDropoffKeyRef.current = key;
      if (!pickupCoords) {
        map.panTo(dropoffCoords);
        if ((map.getZoom() ?? 12) < 14) {
          map.setZoom(14);
        }
      }
    }
  }, [map, pickupCoords, dropoffCoords]);

  return null;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

function RoutePolylineAndDistance({
  origin,
  destination,
  strokeColor,
  onDistanceKm,
  onRouteStatus,
}: {
  origin: Coordinates | null;
  destination: Coordinates | null;
  strokeColor: string;
  onDistanceKm: (km: number) => void;
  onRouteStatus: (status: string | null) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);

  const onDistanceKmRef = useRef(onDistanceKm);
  onDistanceKmRef.current = onDistanceKm;
  const onRouteStatusRef = useRef(onRouteStatus);
  onRouteStatusRef.current = onRouteStatus;

  const originLat = origin?.lat ?? null;
  const originLng = origin?.lng ?? null;
  const destLat = destination?.lat ?? null;
  const destLng = destination?.lng ?? null;

  useEffect(() => {
    polylinesRef.current.forEach((p) => {
      p.setOptions({ strokeColor });
    });
  }, [strokeColor]);

  useEffect(() => {
    if (
      !routesLib ||
      !map ||
      originLat === null ||
      originLng === null ||
      destLat === null ||
      destLng === null
    ) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      if (originLat === null || destLat === null) {
        lastFetchedKeyRef.current = null;
        onRouteStatusRef.current(null);
      }
      return;
    }

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteStatusRef.current('Menghitung jarak rute jalan raya...');

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          onRouteStatusRef.current(
            'Rute kendaraan tidak ditemukan. Anda dapat menyesuaikan jarak secara manual.',
          );
          return;
        }

        const route = routes[0];
        const newPolylines = route.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor,
            strokeOpacity: 0.9,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (route.viewport) {
          map.fitBounds(route.viewport, 48);
        }

        if (typeof route.distanceMeters === 'number' && route.distanceMeters > 0) {
          const km = Math.max(1, Math.min(300, Math.round(route.distanceMeters / 1000)));
          onDistanceKmRef.current(km);
          onRouteStatusRef.current(`Rute jalan raya terhitung otomatis: ${km} km`);
        } else {
          onRouteStatusRef.current(null);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onRouteStatusRef.current(
          'Jarak otomatis belum tersedia untuk titik ini. Silakan atur slider jarak manual.',
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng, strokeColor]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

export function LocationMapPicker({
  cityArea,
  pickupCoords,
  dropoffCoords,
  onSelectPoint,
  onRouteDistanceKm,
}: LocationMapPickerProps) {
  const isDark = usePrefersDarkTheme();
  const placesLib = useMapsLibrary('places');

  const [activeTarget, setActiveTarget] = useState<PinTarget>('pickup');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [routeStatus, setRouteStatus] = useState<string | null>(null);
  const [fetchingPlace, setFetchingPlace] = useState(false);

  const defaultViewport = useMemo(() => AREA_VIEWPORTS[cityArea], [cityArea]);

  const { suggestions, isLoading, error, retry, resetSession } =
    usePlacesAutocompleteSuggestions(searchQuery, defaultViewport.center);

  const handleMapClick = useCallback(
    (event: MapMouseEvent) => {
      const latLng = event.detail.latLng;
      if (!latLng) return;

      const coords: Coordinates = {
        lat: Number(latLng.lat.toFixed(6)),
        lng: Number(latLng.lng.toFixed(6)),
      };
      const fallbackLabel = `Pin Peta (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)})`;
      onSelectPoint(activeTarget, coords, fallbackLabel, false);
    },
    [activeTarget, onSelectPoint],
  );

  const handleMarkerDragEnd = useCallback(
    (target: PinTarget, e: google.maps.MapMouseEvent) => {
      if (!e.latLng) return;
      const coords: Coordinates = {
        lat: Number(e.latLng.lat().toFixed(6)),
        lng: Number(e.latLng.lng().toFixed(6)),
      };
      const fallbackLabel = `Pin Peta (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)})`;
      onSelectPoint(target, coords, fallbackLabel, false);
    },
    [onSelectPoint],
  );

  const handleSelectSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion,
  ) => {
    if (!placesLib || !suggestion.placePrediction) return;
    setSearchError(null);
    setFetchingPlace(true);
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
      });

      const loc = place.location;
      if (!loc) {
        setSearchError('Koordinat lokasi tidak ditemukan. Klik langsung pada peta.');
        return;
      }

      const coords: Coordinates = {
        lat: Number(loc.lat().toFixed(6)),
        lng: Number(loc.lng().toFixed(6)),
      };

      const displayName = place.displayName?.trim() || '';
      const formattedAddress = place.formattedAddress?.trim() || '';
      const label =
        displayName &&
        formattedAddress &&
        !formattedAddress.toLowerCase().includes(displayName.toLowerCase())
          ? `${displayName}, ${formattedAddress}`
          : formattedAddress ||
            displayName ||
            suggestion.placePrediction.text.text ||
            `Pin Peta (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)})`;

      onSelectPoint(activeTarget, coords, label, true);
      setSearchQuery('');
      resetSession();

      if (activeTarget === 'pickup' && !dropoffCoords) {
        setActiveTarget('dropoff');
      }
    } catch (err: unknown) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setSearchError('Gagal memuat detail lokasi. Silakan ketik alamat atau klik peta langsung.');
    } finally {
      setFetchingPlace(false);
    }
  };

  return (
    <div className="rounded-2xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626] p-4 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <p className="text-sm font-bold flex items-center gap-2">
            <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Pilih Titik Jemput &amp; Tujuan di Peta</span>
          </p>
          <p className="text-xs text-[#525252] dark:text-[#A3A3A3] mt-0.5">
            Cari nama jalan/bengkel atau klik langsung di peta untuk memasang pin.
          </p>
        </div>
      </div>

      {/* Mode Selector: Jemput vs Tujuan */}
      <div
        className="grid grid-cols-2 gap-2"
        role="group"
        aria-label="Mode pilih titik pada peta"
      >
        <button
          type="button"
          aria-pressed={activeTarget === 'pickup'}
          onClick={() => setActiveTarget('pickup')}
          className={`min-h-[48px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
            activeTarget === 'pickup'
              ? 'bg-[#0A0A0A] text-[#FFFFFF] border-[#0A0A0A] dark:bg-[#FFFFFF] dark:text-[#0A0A0A] dark:border-[#FFFFFF]'
              : 'bg-[#FFFFFF] text-[#0A0A0A] border-[#E5E5E5] dark:bg-[#0A0A0A] dark:text-[#FFFFFF] dark:border-[#262626] hover:border-[#0A0A0A] dark:hover:border-[#FFFFFF]'
          }`}
        >
          <Navigation className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Pin Jemput (J)</span>
        </button>

        <button
          type="button"
          aria-pressed={activeTarget === 'dropoff'}
          onClick={() => setActiveTarget('dropoff')}
          className={`min-h-[48px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
            activeTarget === 'dropoff'
              ? 'bg-[#0A0A0A] text-[#FFFFFF] border-[#0A0A0A] dark:bg-[#FFFFFF] dark:text-[#0A0A0A] dark:border-[#FFFFFF]'
              : 'bg-[#FFFFFF] text-[#0A0A0A] border-[#E5E5E5] dark:bg-[#0A0A0A] dark:text-[#FFFFFF] dark:border-[#262626] hover:border-[#0A0A0A] dark:hover:border-[#FFFFFF]'
          }`}
        >
          <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Pin Tujuan (T)</span>
        </button>
      </div>

      {/* Search Bar (Places API New AutocompleteSuggestion) */}
      <div className="relative">
        <div className="relative flex items-center">
          <Search
            className="w-4 h-4 absolute left-3.5 text-[#525252] dark:text-[#A3A3A3] pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchError(null);
            }}
            aria-label={
              activeTarget === 'pickup'
                ? 'Cari lokasi titik jemput di Google Maps'
                : 'Cari lokasi alamat tujuan di Google Maps'
            }
            placeholder={
              activeTarget === 'pickup'
                ? 'Cari lokasi jemput (misal: Jl. Soekarno Hatta Malang)...'
                : 'Cari lokasi tujuan/bengkel (misal: Auto2000 Surabaya)...'
            }
            className="w-full min-h-[48px] pl-10 pr-10 rounded-xl bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E5E5E5] dark:border-[#262626] text-sm placeholder:text-[#525252] dark:placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#FFFFFF]"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Hapus pencarian lokasi"
              onClick={() => {
                setSearchQuery('');
                resetSession();
              }}
              className="absolute right-1 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:opacity-75 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {(isLoading || fetchingPlace) && (
          <p className="text-xs text-[#525252] dark:text-[#A3A3A3] mt-1.5">
            {fetchingPlace ? 'Mengambil titik koordinat lokasi...' : 'Mencari saran alamat...'}
          </p>
        )}

        {(error || searchError) && (
          <div
            role="alert"
            className="mt-1.5 text-xs font-medium flex items-center justify-between gap-2 rounded-lg border border-[#0A0A0A] dark:border-[#FFFFFF] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 py-2"
          >
            <span>{searchError || 'Pencarian lokasi gagal dimuat.'}</span>
            {error && (
              <button
                type="button"
                onClick={retry}
                className="underline font-semibold shrink-0 cursor-pointer"
              >
                Coba lagi
              </button>
            )}
          </div>
        )}

        {suggestions.length > 0 && (
          <ul
            role="listbox"
            aria-label="Hasil pencarian alamat"
            className="mt-1.5 rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#0A0A0A] divide-y divide-[#E5E5E5] dark:divide-[#262626] max-h-56 overflow-y-auto shadow-md"
          >
            {suggestions.map((suggestion) => {
              const pred = suggestion.placePrediction;
              if (!pred) return null;
              return (
                <li key={pred.placeId || pred.text.text}>
                  <button
                    type="button"
                    onClick={() => {
                      void handleSelectSuggestion(suggestion);
                    }}
                    className="w-full min-h-[48px] px-3.5 py-2.5 text-left text-xs sm:text-sm hover:bg-[#F5F5F5] dark:hover:bg-[#171717] transition-colors flex items-start gap-2.5 cursor-pointer"
                  >
                    <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-[#525252] dark:text-[#A3A3A3]" aria-hidden="true" />
                    <span>{pred.text.text}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Interactive Map Container (explicit non-zero height) */}
      <div
        data-testid="lowkey-map-container"
        className="w-full h-[300px] sm:h-[360px] rounded-xl overflow-hidden border border-[#E5E5E5] dark:border-[#262626] bg-[#E5E5E5] dark:bg-[#262626]"
      >
        <GoogleMapCanvas
          mapId="DEMO_MAP_ID"
          className="w-full h-full"
          defaultCenter={defaultViewport.center}
          defaultZoom={defaultViewport.zoom}
          gestureHandling="greedy"
          clickableIcons={false}
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl={true}
          colorScheme={isDark ? ColorScheme.DARK : ColorScheme.LIGHT}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          onClick={handleMapClick}
        >
          <MapViewportSync
            cityArea={cityArea}
            pickupCoords={pickupCoords}
            dropoffCoords={dropoffCoords}
          />

          <RoutePolylineAndDistance
            origin={pickupCoords}
            destination={dropoffCoords}
            strokeColor={isDark ? '#FFFFFF' : '#0A0A0A'}
            onDistanceKm={onRouteDistanceKm}
            onRouteStatus={setRouteStatus}
          />

          {pickupCoords && (
            <AdvancedMarker
              position={pickupCoords}
              draggable={true}
              title="Titik Jemput (Geser untuk menyesuaikan)"
              onDragEnd={(e) => handleMarkerDragEnd('pickup', e)}
            >
              <Pin
                background="#0A0A0A"
                borderColor="#FFFFFF"
                glyphColor="#FFFFFF"
                glyphText="J"
                scale={1.15}
              />
            </AdvancedMarker>
          )}

          {dropoffCoords && (
            <AdvancedMarker
              position={dropoffCoords}
              draggable={true}
              title="Alamat Tujuan (Geser untuk menyesuaikan)"
              onDragEnd={(e) => handleMarkerDragEnd('dropoff', e)}
            >
              <Pin
                background="#FFFFFF"
                borderColor="#0A0A0A"
                glyphColor="#0A0A0A"
                glyphText="T"
                scale={1.15}
              />
            </AdvancedMarker>
          )}
        </GoogleMapCanvas>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#525252] dark:text-[#A3A3A3]">
        <span>
          Klik peta untuk menempatkan pin{' '}
          <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">
            {activeTarget === 'pickup' ? 'Jemput (J)' : 'Tujuan (T)'}
          </strong>{' '}
          atau geser pin yang sudah terpasang.
        </span>
        {routeStatus && (
          <span className="font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] inline-flex items-center gap-1.5 font-mono-tabular">
            <Route className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{routeStatus}</span>
          </span>
        )}
      </div>
    </div>
  );
}
