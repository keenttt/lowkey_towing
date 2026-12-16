import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Navigation, Route, Search, X } from 'lucide-react';
import { estimateHaversineKm, type CityArea, type Coordinates } from '../utils/towing';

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

interface NominatimSearchItem {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

const AREA_VIEWPORTS: Record<
  CityArea,
  { center: Coordinates; zoom: number; viewbox: string }
> = {
  'Malang Raya': {
    center: { lat: -7.96662, lng: 112.632632 },
    zoom: 12,
    viewbox: '112.40,-7.75,112.85,-8.25',
  },
  'Surabaya Raya': {
    center: { lat: -7.257472, lng: 112.752088 },
    zoom: 12,
    viewbox: '112.50,-7.10,112.90,-7.55',
  },
  'Antar-Kota (Malang ↔ Surabaya)': {
    center: { lat: -7.61, lng: 112.71 },
    zoom: 9,
    viewbox: '112.35,-7.10,112.95,-8.25',
  },
};

function createPinIcon(label: 'J' | 'T'): L.DivIcon {
  const isPickup = label === 'J';
  const bg = isPickup ? '#0A0A0A' : '#FFFFFF';
  const fg = isPickup ? '#FFFFFF' : '#0A0A0A';
  const border = isPickup ? '#FFFFFF' : '#0A0A0A';

  return L.divIcon({
    className: 'lowkey-custom-pin',
    html: `<div style="width:32px;height:32px;border-radius:9999px;background:${bg};color:${fg};border:2.5px solid ${border};box-shadow:0 4px 12px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;font-family:Inter,sans-serif;">${label}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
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

export function LocationMapPicker({
  cityArea,
  pickupCoords,
  dropoffCoords,
  onSelectPoint,
  onRouteDistanceKm,
}: LocationMapPickerProps) {
  const isDark = usePrefersDarkTheme();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const pickupMarkerRef = useRef<L.Marker | null>(null);
  const dropoffMarkerRef = useRef<L.Marker | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const prevAreaRef = useRef<CityArea>(cityArea);

  const [activeTarget, setActiveTarget] = useState<PinTarget>('pickup');
  const activeTargetRef = useRef<PinTarget>(activeTarget);
  activeTargetRef.current = activeTarget;

  const onSelectPointRef = useRef(onSelectPoint);
  onSelectPointRef.current = onSelectPoint;

  const onRouteDistanceKmRef = useRef(onRouteDistanceKm);
  onRouteDistanceKmRef.current = onRouteDistanceKm;

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<NominatimSearchItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [routeStatus, setRouteStatus] = useState<string | null>(null);

  const viewport = useMemo(() => AREA_VIEWPORTS[cityArea], [cityArea]);

  const reverseLookupAddress = async (
    target: PinTarget,
    coords: Coordinates,
  ): Promise<void> => {
    const fallbackLabel = `Pin Peta (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)})`;
    onSelectPointRef.current(target, coords, fallbackLabel, false);

    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 4000);
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.lat}&lon=${coords.lng}&accept-language=id`;
      const res = await fetch(url, { signal: controller.signal });
      window.clearTimeout(timeoutId);
      if (!res.ok) return;
      const data = (await res.json()) as { display_name?: string };
      if (data.display_name && data.display_name.trim().length >= 5) {
        onSelectPointRef.current(
          target,
          coords,
          data.display_name.split(',').slice(0, 4).join(', ').trim(),
          false,
        );
      }
    } catch {
      // Fallback coordinates label is already set cleanly
    }
  };

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const initial = AREA_VIEWPORTS[cityArea];
    const map = L.map(mapContainerRef.current, {
      center: [initial.center.lat, initial.center.lng],
      zoom: initial.zoom,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const coords: Coordinates = {
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      };
      void reverseLookupAddress(activeTargetRef.current, coords);
    });

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      pickupMarkerRef.current = null;
      dropoffMarkerRef.current = null;
      routeLineRef.current = null;
    };
  }, []);

  // Re-center map when operational area switches and pins are not placed yet
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (prevAreaRef.current !== cityArea) {
      prevAreaRef.current = cityArea;
      if (!pickupCoords && !dropoffCoords) {
        map.setView([viewport.center.lat, viewport.center.lng], viewport.zoom);
      }
    }
  }, [cityArea, viewport, pickupCoords, dropoffCoords]);

  // Sync pickup marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (!pickupCoords) {
      if (pickupMarkerRef.current) {
        pickupMarkerRef.current.remove();
        pickupMarkerRef.current = null;
      }
      return;
    }

    if (!pickupMarkerRef.current) {
      const marker = L.marker([pickupCoords.lat, pickupCoords.lng], {
        icon: createPinIcon('J'),
        draggable: true,
        title: 'Titik Jemput (Geser untuk menyesuaikan)',
      }).addTo(map);

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        const coords: Coordinates = {
          lat: Number(pos.lat.toFixed(6)),
          lng: Number(pos.lng.toFixed(6)),
        };
        void reverseLookupAddress('pickup', coords);
      });

      pickupMarkerRef.current = marker;
    } else {
      pickupMarkerRef.current.setLatLng([pickupCoords.lat, pickupCoords.lng]);
    }

    if (!dropoffCoords) {
      map.setView([pickupCoords.lat, pickupCoords.lng], Math.max(map.getZoom(), 14));
    }
  }, [pickupCoords, dropoffCoords]);

  // Sync dropoff marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (!dropoffCoords) {
      if (dropoffMarkerRef.current) {
        dropoffMarkerRef.current.remove();
        dropoffMarkerRef.current = null;
      }
      return;
    }

    if (!dropoffMarkerRef.current) {
      const marker = L.marker([dropoffCoords.lat, dropoffCoords.lng], {
        icon: createPinIcon('T'),
        draggable: true,
        title: 'Alamat Tujuan (Geser untuk menyesuaikan)',
      }).addTo(map);

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        const coords: Coordinates = {
          lat: Number(pos.lat.toFixed(6)),
          lng: Number(pos.lng.toFixed(6)),
        };
        void reverseLookupAddress('dropoff', coords);
      });

      dropoffMarkerRef.current = marker;
    } else {
      dropoffMarkerRef.current.setLatLng([dropoffCoords.lat, dropoffCoords.lng]);
    }

    if (!pickupCoords) {
      map.setView([dropoffCoords.lat, dropoffCoords.lng], Math.max(map.getZoom(), 14));
    }
  }, [dropoffCoords, pickupCoords]);

  // Compute driving route (OSRM free public API + Haversine fallback)
  const pickupLat = pickupCoords?.lat ?? null;
  const pickupLng = pickupCoords?.lng ?? null;
  const dropoffLat = dropoffCoords?.lat ?? null;
  const dropoffLng = dropoffCoords?.lng ?? null;

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (
      pickupLat === null ||
      pickupLng === null ||
      dropoffLat === null ||
      dropoffLng === null
    ) {
      if (routeLineRef.current) {
        routeLineRef.current.remove();
        routeLineRef.current = null;
      }
      setRouteStatus(null);
      return;
    }

    const lineColor = isDark ? '#FFFFFF' : '#0A0A0A';
    if (routeLineRef.current) {
      routeLineRef.current.setStyle({ color: lineColor });
    }

    let cancelled = false;
    const controller = new AbortController();
    setRouteStatus('Menghitung jarak rute...');

    const url = `https://router.project-osrm.org/route/v1/driving/${pickupLng},${pickupLat};${dropoffLng},${dropoffLat}?overview=full&geometries=geojson`;

    fetch(url, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error('OSRM unavailable');
        return res.json() as Promise<{
          routes?: Array<{
            distance: number;
            geometry?: { coordinates: [number, number][] };
          }>;
        }>;
      })
      .then((data) => {
        if (cancelled) return;
        const route = data.routes?.[0];
        if (!route || !route.geometry?.coordinates?.length) {
          throw new Error('No route geometry');
        }

        const latLngs: [number, number][] = route.geometry.coordinates.map(
          ([lng, lat]) => [lat, lng],
        );

        if (routeLineRef.current) {
          routeLineRef.current.remove();
        }
        const polyline = L.polyline(latLngs, {
          color: lineColor,
          weight: 4,
          opacity: 0.9,
        }).addTo(map);
        routeLineRef.current = polyline;
        map.fitBounds(polyline.getBounds(), { padding: [36, 36] });

        const km = Math.max(1, Math.min(300, Math.round(route.distance / 1000)));
        onRouteDistanceKmRef.current(km);
        setRouteStatus(`Rute jalan raya terhitung: ${km} km`);
      })
      .catch(() => {
        if (cancelled) return;
        const fallbackPoints: [number, number][] = [
          [pickupLat, pickupLng],
          [dropoffLat, dropoffLng],
        ];
        if (routeLineRef.current) {
          routeLineRef.current.remove();
        }
        const polyline = L.polyline(fallbackPoints, {
          color: lineColor,
          weight: 3,
          dashArray: '6, 6',
          opacity: 0.85,
        }).addTo(map);
        routeLineRef.current = polyline;
        map.fitBounds(polyline.getBounds(), { padding: [36, 36] });

        const km = estimateHaversineKm(
          { lat: pickupLat, lng: pickupLng },
          { lat: dropoffLat, lng: dropoffLng },
        );
        onRouteDistanceKmRef.current(km);
        setRouteStatus(`Estimasi jarak peta: ${km} km`);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [pickupLat, pickupLng, dropoffLat, dropoffLng, isDark]);

  // Debounced OpenStreetMap Nominatim search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 3) {
      setSearchResults([]);
      setSearchLoading(false);
      setSearchError(null);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const timerId = window.setTimeout(() => {
      setSearchLoading(true);
      setSearchError(null);
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=id&limit=5&accept-language=id&viewbox=${encodeURIComponent(
        viewport.viewbox,
      )}&q=${encodeURIComponent(trimmed)}`;

      fetch(url, { signal: controller.signal })
        .then((res) => {
          if (!res.ok) throw new Error('Search failed');
          return res.json() as Promise<NominatimSearchItem[]>;
        })
        .then((items) => {
          if (cancelled) return;
          setSearchResults(items);
          setSearchLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setSearchResults([]);
          setSearchLoading(false);
          setSearchError(
            'Pencarian alamat sedang sibuk. Anda dapat klik langsung di peta atau ketik alamat manual.',
          );
        });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      controller.abort();
    };
  }, [searchQuery, viewport.viewbox]);

  const handleSelectSearchResult = (item: NominatimSearchItem) => {
    const lat = Number(Number(item.lat).toFixed(6));
    const lng = Number(Number(item.lon).toFixed(6));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const coords: Coordinates = { lat, lng };
    const cleanLabel = item.display_name.split(',').slice(0, 4).join(', ').trim();

    onSelectPoint(activeTarget, coords, cleanLabel, true);
    setSearchQuery('');
    setSearchResults([]);

    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView([lat, lng], 15);
    }
    if (activeTarget === 'pickup' && !dropoffCoords) {
      setActiveTarget('dropoff');
    }
  };

  return (
    <div className="rounded-2xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626] p-4 space-y-3.5">
      <div>
        <p className="text-sm font-bold flex items-center gap-2">
          <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Pilih Titik Jemput &amp; Tujuan di Peta</span>
        </p>
        <p className="text-xs text-[#525252] dark:text-[#A3A3A3] mt-0.5">
          Cari nama jalan/area atau klik langsung pada peta OpenStreetMap untuk memasang pin.
        </p>
      </div>

      {/* Mode Selector */}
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

      {/* Search Bar */}
      <div className="relative">
        <div className="relative flex items-center">
          <Search
            className="w-4 h-4 absolute left-3.5 text-[#525252] dark:text-[#A3A3A3] pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={
              activeTarget === 'pickup'
                ? 'Cari lokasi titik jemput di peta'
                : 'Cari lokasi alamat tujuan di peta'
            }
            placeholder={
              activeTarget === 'pickup'
                ? 'Cari lokasi jemput (misal: Jl. Soekarno Hatta Malang)...'
                : 'Cari lokasi tujuan (misal: Tunjungan Plaza Surabaya)...'
            }
            className="w-full min-h-[48px] pl-10 pr-10 rounded-xl bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E5E5E5] dark:border-[#262626] text-sm placeholder:text-[#525252] dark:placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#FFFFFF]"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Hapus pencarian lokasi"
              onClick={() => {
                setSearchQuery('');
                setSearchResults([]);
              }}
              className="absolute right-1 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:opacity-75 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {searchLoading && (
          <p className="text-xs text-[#525252] dark:text-[#A3A3A3] mt-1.5">
            Mencari alamat...
          </p>
        )}

        {searchError && (
          <p
            role="alert"
            className="mt-1.5 text-xs font-medium rounded-lg border border-[#0A0A0A] dark:border-[#FFFFFF] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 py-2"
          >
            {searchError}
          </p>
        )}

        {searchResults.length > 0 && (
          <ul
            role="listbox"
            aria-label="Hasil pencarian alamat"
            className="mt-1.5 rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#0A0A0A] divide-y divide-[#E5E5E5] dark:divide-[#262626] max-h-56 overflow-y-auto shadow-md"
          >
            {searchResults.map((item) => (
              <li key={item.place_id}>
                <button
                  type="button"
                  onClick={() => handleSelectSearchResult(item)}
                  className="w-full min-h-[48px] px-3.5 py-2.5 text-left text-xs sm:text-sm hover:bg-[#F5F5F5] dark:hover:bg-[#171717] transition-colors flex items-start gap-2.5 cursor-pointer"
                >
                  <MapPin
                    className="w-4 h-4 shrink-0 mt-0.5 text-[#525252] dark:text-[#A3A3A3]"
                    aria-hidden="true"
                  />
                  <span>{item.display_name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Leaflet Map Canvas (explicit non-zero height) */}
      <div
        ref={mapContainerRef}
        data-testid="lowkey-map-container"
        className="lowkey-leaflet-map w-full h-[300px] sm:h-[360px] rounded-xl overflow-hidden border border-[#E5E5E5] dark:border-[#262626]"
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#525252] dark:text-[#A3A3A3]">
        <span>
          Klik peta untuk memasang pin{' '}
          <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">
            {activeTarget === 'pickup' ? 'Jemput (J)' : 'Tujuan (T)'}
          </strong>{' '}
          atau geser pin yang terpasang.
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
