import React, { useCallback, useEffect, useState } from 'react';
import { APIProvider, Map as GoogleMap, AdvancedMarker, useMap } from '@vis.gl/react-google-maps';
import { Crosshair, MapPin, Trash2 } from 'lucide-react';
import { BTN_SECONDARY } from './ui';

interface CustomerLocationPickerProps {
  lat: string;
  lng: string;
  branchCity?: string;
  onChange: (lat: string, lng: string) => void;
}

const DEFAULT_CENTER = { lat: -6.1865, lng: 106.824 };

function cityDefaultCenter(city?: string): { lat: number; lng: number } {
  const c = (city || '').toLowerCase();
  if (c.includes('bandung')) return { lat: -6.8856, lng: 107.6152 };
  if (c.includes('surabaya')) return { lat: -7.2748, lng: 112.7524 };
  if (c.includes('yogyakarta') || c.includes('jogja')) return { lat: -7.7956, lng: 110.3695 };
  if (c.includes('semarang')) return { lat: -6.9932, lng: 110.4203 };
  if (c.includes('medan')) return { lat: 3.5952, lng: 98.6722 };
  if (c.includes('makassar')) return { lat: -5.1477, lng: 119.4327 };
  if (c.includes('denpasar') || c.includes('bali')) return { lat: -8.6705, lng: 115.2126 };
  return DEFAULT_CENTER;
}

function MapPanController({ target }: { target: { lat: number; lng: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (map && target) {
      map.panTo(target);
    }
  }, [map, target]);
  return null;
}

export function CustomerLocationPicker({
  lat,
  lng,
  branchCity,
  onChange,
}: CustomerLocationPickerProps) {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [panTarget, setPanTarget] = useState<{ lat: number; lng: number } | null>(null);

  const parsedLat = lat.trim() !== '' ? Number(lat) : NaN;
  const parsedLng = lng.trim() !== '' ? Number(lng) : NaN;
  const hasValidPin =
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180;

  const fallbackCenter = cityDefaultCenter(branchCity);
  const currentPin = hasValidPin ? { lat: parsedLat, lng: parsedLng } : null;

  const setPoint = useCallback(
    (nextLat: number, nextLng: number, shouldPan = false) => {
      const rLat = nextLat.toFixed(6);
      const rLng = nextLng.toFixed(6);
      onChange(rLat, rLng);
      setGeoError('');
      if (shouldPan) {
        setPanTarget({ lat: Number(rLat), lng: Number(rLng) });
      }
    },
    [onChange],
  );

  const handleUseMyGps = () => {
    if (!navigator.geolocation) {
      setGeoError('Peramban tidak mendukung fitur GPS / Geolocation.');
      return;
    }
    setLocating(true);
    setGeoError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setPoint(pos.coords.latitude, pos.coords.longitude, true);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Izin lokasi ditolak. Aktifkan izin lokasi browser atau klik titik langsung pada peta.');
        } else {
          setGeoError('Gagal mengambil sinyal GPS. Silakan klik titik lokasi secara manual pada peta.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          <MapPin className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
          <span>Titik Koordinat di Peta</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUseMyGps}
            disabled={locating}
            className={`${BTN_SECONDARY} !py-1.5 !px-2.5 !text-xs`}
          >
            <Crosshair className={`w-3.5 h-3.5 ${locating ? 'animate-spin' : ''}`} />
            {locating ? 'Mencari GPS...' : 'Lokasi GPS Saya'}
          </button>
          {hasValidPin && (
            <button
              type="button"
              onClick={() => {
                onChange('', '');
                setGeoError('');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg border border-zinc-200 dark:border-zinc-700 transition-colors cursor-pointer"
              title="Hapus titik koordinat"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      {geoError && (
        <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 rounded-lg px-3 py-2">
          {geoError}
        </div>
      )}

      {apiKey ? (
        <div className="relative h-60 sm:h-64 w-full rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800">
          <APIProvider apiKey={apiKey}>
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={currentPin || fallbackCenter}
              defaultZoom={currentPin ? 16 : 13}
              gestureHandling="greedy"
              streetViewControl={false}
              fullscreenControl={false}
              mapTypeControl={true}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              onClick={(ev) => {
                const ll = ev.detail.latLng;
                if (ll) setPoint(ll.lat, ll.lng, false);
              }}
              style={{ width: '100%', height: '100%' }}
            >
              <MapPanController target={panTarget} />
              {currentPin && (
                <AdvancedMarker
                  position={currentPin}
                  draggable={true}
                  title="Geser pin untuk menyesuaikan lokasi pelanggan"
                  onDragEnd={(ev) => {
                    const p = ev.latLng;
                    if (p) setPoint(p.lat(), p.lng(), false);
                  }}
                >
                  <div className="w-8 h-8 rounded-full bg-teal-700 border-2 border-white shadow-md flex items-center justify-center text-white">
                    <MapPin className="w-4 h-4" />
                  </div>
                </AdvancedMarker>
              )}
            </GoogleMap>
          </APIProvider>
          <div className="pointer-events-none absolute bottom-2 left-2 right-2 flex justify-between items-center gap-2">
            <span className="px-2.5 py-1 rounded-md bg-white/95 dark:bg-zinc-900/95 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 shadow-xs">
              {hasValidPin
                ? `Pin: ${parsedLat.toFixed(6)}, ${parsedLng.toFixed(6)} · Geser atau klik untuk ubah`
                : 'Klik pada peta untuk meletakkan pin lokasi pelanggan'}
            </span>
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/40 text-xs text-zinc-600 dark:text-zinc-400">
          Kunci API Google Maps belum aktif. Anda tetap dapat menggunakan tombol <strong>Lokasi GPS Saya</strong> atau mengisi Latitude &amp; Longitude secara manual di bawah.
        </div>
      )}
    </div>
  );
}
