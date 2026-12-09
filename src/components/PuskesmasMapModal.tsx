import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { APIProvider, Map, AdvancedMarker, useMap, type MapMouseEvent } from '@vis.gl/react-google-maps';
import { X, MapPin, Navigation, Search, Loader2, ExternalLink, LocateFixed, List, Map as MapIcon } from 'lucide-react';
import { authorizedFetch } from '../lib/api';
import { useLanguage } from '../contexts/LanguageContext';
import SegmentedTabs from './ui/SegmentedTabs';

type Point = { lat: number; lng: number };
type Origin = Point & { source: 'device' | 'manual' | 'area' | 'ip'; accuracy?: number; label?: string };
type Facility = Point & {
  id: string;
  name: string;
  address: string | null;
  distanceMeters: number;
  dataSource: 'google_places' | 'kemenkes_directory';
};
const browserKey = import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY || '';
const inputClass = 'min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 dark:border-slate-600 dark:bg-slate-800 dark:text-white';
const buttonClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer';

function MapCenter({ point }: { point: Point }) {
  const map = useMap();
  useEffect(() => { if (map) { map.panTo(point); map.setZoom(14); } }, [map, point]);
  return null;
}

export default function PuskesmasMapModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [radius, setRadius] = useState(5000);
  const [results, setResults] = useState<Facility[]>([]);
  const [selected, setSelected] = useState<Facility | null>(null);
  const [status, setStatus] = useState('idle');
  const [searchError, setSearchError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [areaQuery, setAreaQuery] = useState('');
  const [areas, setAreas] = useState<(Point & { id: string; label: string })[]>([]);
  const [areaError, setAreaError] = useState('');
  const [areaLoading, setAreaLoading] = useState(false);
  const [mobilePane, setMobilePane] = useState<'list' | 'map'>('list');
  const [directoryLoading, setDirectoryLoading] = useState(false);

  const loadCuratedBackupDirectory = async () => {
    setDirectoryLoading(true);
    try {
      const qs = new URLSearchParams();
      if (origin) {
        qs.set('lat', String(origin.lat));
        qs.set('lng', String(origin.lng));
        qs.set('radiusMeters', String(Math.max(radius, 25000)));
      } else if (areaQuery.trim()) {
        qs.set('query', areaQuery.trim());
      }
      const res = await authorizedFetch(`/api/puskesmas/directory?${qs.toString()}`);
      const data = await res.json();
      if (res.ok && Array.isArray(data?.result?.puskesmas)) {
        setResults(data.result.puskesmas);
        setStatus(data.result.puskesmas.length ? 'ok' : 'empty');
        setSearchError('');
      }
    } catch {
      // keep existing error state
    } finally {
      setDirectoryLoading(false);
    }
  };
  const closeHandler = useRef(onClose);
  closeHandler.current = onClose;
  const locationRequest = useRef(0);
  const searchRequest = useRef(0);
  const areaController = useRef<AbortController | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  const mobileTabs = useMemo(
    () => [
      { id: 'list' as const, label: isEn ? `List (${results.length})` : `Daftar (${results.length})`, icon: List },
      { id: 'map' as const, label: isEn ? 'Interactive Map' : 'Peta Interaktif', icon: MapIcon },
    ],
    [isEn, results.length],
  );

  const locate = useCallback((highAccuracy = false) => {
    const requestId = ++locationRequest.current;
    setOrigin(null); setLocationError(''); setLocationLoading(true);
    const isCurrent = () => requestId === locationRequest.current;
    const getPosition = (options: PositionOptions) => new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, options);
    });
    const finish = (point: Origin | null, message = '') => {
      if (!isCurrent()) return;
      locationRequest.current++;
      setLocationLoading(false); setLocationError(message);
      if (point) setOrigin(point);
    };
    const fromIp = async (reason: string) => {
      try {
        const response = await authorizedFetch('/api/puskesmas/ip-location', { signal: AbortSignal.timeout(8000) });
        const data = await response.json();
        if (!isCurrent()) return;
        if (!response.ok) throw new Error(data.error);
        finish(
          { lat: data.lat, lng: data.lng, source: 'ip', label: data.label },
          isEn
            ? `${reason} Using approximate network location${data.label ? ` (${data.label})` : ''}. Tap the map to adjust the pin.`
            : `${reason} Memakai perkiraan lokasi dari jaringan${data.label ? ` (${data.label})` : ''}. Klik peta untuk mengoreksi titik.`,
        );
      } catch {
        finish(
          null,
          isEn
            ? `${reason} Search an area or pick a point on the map.`
            : `${reason} Cari wilayah atau pilih titik pada peta.`,
        );
      }
    };
    (async () => {
      if (!navigator.geolocation) {
        await fromIp(isEn ? 'Device location is not supported.' : 'Perangkat belum menyediakan lokasi.');
        return;
      }
      let position: GeolocationPosition | null = null; let denied = false;
      try { position = await getPosition({ enableHighAccuracy: highAccuracy, timeout: 15000, maximumAge: 60000 }); }
      catch (first) {
        if ((first as GeolocationPositionError).code === 1) denied = true;
        else {
          try { position = await getPosition({ enableHighAccuracy: !highAccuracy, timeout: 20000, maximumAge: 0 }); }
          catch (second) { denied = (second as GeolocationPositionError).code === 1; }
        }
      }
      if (!isCurrent()) return;
      if (position) {
        const { latitude, longitude, accuracy } = position.coords;
        finish(
          { lat: latitude, lng: longitude, source: 'device', accuracy },
          accuracy > 1000
            ? isEn
              ? `Device location accuracy is low (±${Math.round(accuracy)} m). Tap the map to adjust.`
              : `Lokasi perangkat kurang akurat (±${Math.round(accuracy)} m). Klik peta untuk mengoreksi titik.`
            : '',
        );
      } else if (denied) {
        finish(
          null,
          isEn
            ? 'Location permission denied. Enable it in browser settings, or search an area / tap the map.'
            : 'Izin lokasi belum diberikan. Aktifkan izin lokasi di pengaturan situs browser, atau cari wilayah/pilih titik pada peta.',
        );
      } else {
        await fromIp(
          isEn
            ? 'Device location unavailable (ensure system location services are enabled).'
            : 'Lokasi perangkat belum tersedia (pastikan layanan lokasi sistem aktif).',
        );
      }
    })();
  }, [isEn]);

  const chooseOrigin = (point: Origin) => {
    locationRequest.current++;
    setLocationLoading(false); setLocationError(''); setOrigin(point); setRadius(5000); setSelected(null);
  };

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    const appRoot = document.getElementById('root');
    const wasInert = appRoot?.hasAttribute('inert') ?? false;
    setAreaLoading(false); setAreaError(''); setAreas([]); setMobilePane('list');
    document.body.style.overflow = 'hidden';
    if (appRoot && !wasInert) appRoot.setAttribute('inert', '');
    closeButton.current?.focus();
    locate();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeHandler.current();
      if (event.key === 'Tab') {
        const panel = closeButton.current?.closest('[role="dialog"]');
        const focusable = panel?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])');
        if (!focusable?.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', keydown);
    return () => {
      locationRequest.current++;
      areaController.current?.abort();
      document.body.style.overflow = previousOverflow;
      if (appRoot && !wasInert) appRoot.removeAttribute('inert');
      document.removeEventListener('keydown', keydown);
      previousFocus?.focus();
    };
  }, [isOpen, locate]);

  useEffect(() => {
    const requestId = ++searchRequest.current;
    setResults([]); setSelected(null); setSearchError('');
    if (!isOpen || !origin) { setStatus('idle'); return; }
    const controller = new AbortController(); setStatus('loading');
    authorizedFetch('/api/nearby-puskesmas', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      body: JSON.stringify({ lat: origin.lat, lng: origin.lng, originSource: origin.source, accuracyMeters: origin.accuracy, radiusMeters: radius }),
    }).then(async response => {
      const data = await response.json();
      if (requestId !== searchRequest.current || controller.signal.aborted) return;
      if (!response.ok) {
        setStatus(data.status || 'provider_unavailable');
        setSearchError(
          data.error ||
            (isEn
              ? 'Search could not be completed. Try again or open Google Maps.'
              : 'Pencarian belum berhasil. Coba lagi atau buka Google Maps.'),
        );
        return;
      }
      setResults(data.result?.puskesmas || []); setStatus(data.status);
    }).catch(() => {
      if (controller.signal.aborted || requestId !== searchRequest.current) return;
      setStatus('provider_unavailable');
      setSearchError(
        isEn
          ? 'Search could not be completed. Try again or open Google Maps.'
          : 'Pencarian belum berhasil. Coba lagi atau buka Google Maps.',
      );
    });
    return () => { searchRequest.current++; controller.abort(); };
  }, [isOpen, origin, radius, refresh, isEn]);

  const searchArea = async (event: React.FormEvent) => {
    event.preventDefault(); areaController.current?.abort();
    const controller = new AbortController(); areaController.current = controller;
    setAreaError(''); setAreas([]); setAreaLoading(true);
    try {
      const response = await authorizedFetch(`/api/puskesmas/areas?query=${encodeURIComponent(areaQuery.trim())}`, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) });
      const data = await response.json(); if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(data.error);
      setAreas(data.areas);
      if (!data.areas.length) {
        setAreaError(
          isEn
            ? 'Area not found. Try entering a subdistrict and city name.'
            : 'Wilayah belum ditemukan. Coba nama kecamatan beserta kotanya.',
        );
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setAreaError(
          error instanceof Error
            ? error.message
            : isEn ? 'Area not found.' : 'Wilayah belum ditemukan.',
        );
      }
    }
    finally { if (!controller.signal.aborted) setAreaLoading(false); }
  };

  const mapsQuery = origin ? `puskesmas near ${origin.lat},${origin.lng}` : `puskesmas ${areaQuery || 'terdekat'} Indonesia`;
  const mapsUrl = `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: mapsQuery })}`;
  const mapClick = (event: MapMouseEvent) => {
    if (event.detail.latLng) {
      chooseOrigin({ ...event.detail.latLng, source: 'manual' });
    }
  };

  return createPortal(<AnimatePresence>{isOpen && (
    <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-black/65 sm:p-5" onClick={onClose}>
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-labelledby="puskesmas-title"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 16 }}
        onClick={event => event.stopPropagation()}
        className="flex h-[94dvh] sm:h-[90dvh] sm:max-h-[850px] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl bg-white text-slate-900 shadow-2xl pb-safe sm:pb-0 dark:bg-slate-900 dark:text-white"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:p-6 dark:border-slate-700 shrink-0">
          <div className="min-w-0">
            <h2 id="puskesmas-title" className="flex items-center gap-2 text-lg sm:text-xl font-bold">
              <MapPin className="h-5 w-5 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
              <span>{isEn ? 'Nearby Health Centers (Puskesmas)' : 'Puskesmas Terdekat'}</span>
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {isEn
                ? 'Choose a location to find nearby health facilities from map data.'
                : 'Pilih lokasi, lalu temukan fasilitas dari sumber peta.'}
            </p>
          </div>
          <button
            ref={closeButton}
            type="button"
            aria-label={isEn ? 'Close map' : 'Tutup peta'}
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* Mobile (< md) List vs Map tab toggle so neither panel gets squished in portrait or landscape */}
        {browserKey && (
          <div className="md:hidden px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 shrink-0">
            <SegmentedTabs
              items={mobileTabs}
              value={mobilePane}
              onChange={(val) => setMobilePane(val)}
              ariaLabel={isEn ? 'Switch between facility list and map' : 'Pilih tampilan daftar atau peta'}
              className="w-full"
            />
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div className={`${mobilePane === 'list' ? 'block' : 'hidden'} md:block min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 md:max-w-md`}>
            <button type="button" onClick={() => locate(true)} className={buttonClass}>
              <LocateFixed className="h-4 w-4" aria-hidden="true" />
              <span>
                {locationLoading
                  ? isEn ? 'Detecting location…' : 'Mencari lokasi…'
                  : isEn ? 'Detect my location' : 'Deteksi ulang lokasi'}
              </span>
            </button>

            {locationError && (
              <p role="status" className="mt-3 rounded-xl bg-amber-50 border border-amber-200 dark:border-amber-800/60 p-3 text-sm text-amber-900 dark:bg-amber-950/70 dark:text-amber-200 leading-relaxed">
                {locationError}
              </p>
            )}

            {origin && (
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                {origin.source === 'area'
                  ? isEn ? `Area center: ${origin.label}` : `Dari pusat area: ${origin.label}`
                  : origin.source === 'manual'
                    ? isEn ? 'From the point you picked on the map' : 'Dari titik yang kamu pilih di peta'
                    : origin.source === 'ip'
                      ? isEn ? 'Approximate network location' : 'Perkiraan lokasi dari jaringan'
                      : isEn
                        ? `Device location, accuracy ±${Math.round(origin.accuracy || 0)} m`
                        : `Lokasi perangkat, akurasi ±${Math.round(origin.accuracy || 0)} m`}
              </p>
            )}

            <form onSubmit={searchArea} className="mt-4 space-y-2">
              <label htmlFor="puskesmas-area" className="block text-sm font-semibold">
                {isEn ? 'Search village or subdistrict' : 'Cari kelurahan atau kecamatan'}
              </label>
              <div className="flex gap-2">
                <input
                  id="puskesmas-area"
                  value={areaQuery}
                  onChange={event => setAreaQuery(event.target.value)}
                  minLength={3}
                  maxLength={150}
                  placeholder={isEn ? 'Example: Sidorejo, Salatiga' : 'Contoh: Sidorejo, Salatiga'}
                  className={inputClass}
                  required
                />
                <button
                  type="submit"
                  aria-label={isEn ? 'Search area' : 'Cari wilayah'}
                  disabled={areaLoading}
                  className={buttonClass}
                >
                  {areaLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </form>

            {areaError && <p role="status" className="mt-2 text-sm text-amber-800 dark:text-amber-300">{areaError}</p>}

            {areas.map(area => (
              <button
                type="button"
                key={area.id}
                onClick={() => { chooseOrigin({ lat: area.lat, lng: area.lng, label: area.label, source: 'area' }); setAreas([]); }}
                className="mt-2 min-h-11 w-full rounded-xl border border-teal-200 dark:border-teal-800 p-3 text-left text-sm hover:bg-teal-50 dark:hover:bg-teal-950 cursor-pointer"
              >
                {isEn ? `Use area: ${area.label}` : `Gunakan area ${area.label}`}
              </button>
            ))}

            <label className="mt-4 flex items-center justify-between gap-3 text-sm font-semibold">
              <span>{isEn ? 'Search radius' : 'Radius pencarian'}</span>
              <select
                value={radius}
                onChange={event => setRadius(Number(event.target.value))}
                className="min-h-11 rounded-xl border border-slate-300 bg-white dark:bg-slate-800 px-3 text-base dark:border-slate-600"
              >
                <option value={5000}>5 km</option>
                <option value={10000}>10 km</option>
                <option value={25000}>25 km</option>
              </select>
            </label>

            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-teal-700 px-4 text-sm font-semibold text-teal-800 dark:border-teal-400 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>{isEn ? 'Open Google Maps' : 'Buka Google Maps'}</span>
            </a>

            <div aria-live="polite" className="mt-4 space-y-3">
              {status === 'idle' && (
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isEn
                    ? 'Select your device location, search an area, or pick a point on the map to start searching.'
                    : 'Tentukan lokasi perangkat, wilayah, atau titik pada peta untuk memulai pencarian.'}
                </p>
              )}
              {status === 'loading' && (
                <p role="status" className="flex items-center gap-2 text-sm text-teal-700 dark:text-teal-300">
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  <span>{isEn ? 'Searching nearby health centers…' : 'Mencari puskesmas…'}</span>
                </p>
              )}
              {searchError && (
                <div role="alert" className="rounded-xl bg-amber-50 border border-amber-200 dark:border-amber-800/60 p-3.5 text-sm text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">
                  <p>{searchError}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setRefresh(value => value + 1)}
                      className="min-h-11 px-3 rounded-lg bg-amber-100 dark:bg-amber-900/60 font-semibold cursor-pointer"
                    >
                      {isEn ? 'Try again' : 'Coba lagi'}
                    </button>
                    <button
                      type="button"
                      disabled={directoryLoading}
                      onClick={() => void loadCuratedBackupDirectory()}
                      className="min-h-11 px-3 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {directoryLoading
                        ? isEn ? 'Loading directory...' : 'Memuat direktori...'
                        : isEn ? 'Use Curated Kemenkes Directory' : 'Buka Direktori Cadangan Kemenkes'}
                    </button>
                  </div>
                </div>
              )}
              {status === 'empty' && (
                <p className="rounded-xl bg-slate-100 p-3.5 text-sm leading-relaxed dark:bg-slate-800">
                  {isEn
                    ? `No matching health centers found within ${radius / 1000} km. Increase the radius or adjust the search pin.`
                    : `Belum ada hasil puskesmas yang sesuai dalam radius ${radius / 1000} km. Perluas radius atau koreksi titik pencarian.`}
                </p>
              )}
              {results.length > 0 && (
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {isEn
                    ? `Found ${results.length} facilities, sorted by straight-line distance.`
                    : `Ditemukan ${results.length} hasil, diurutkan menurut jarak garis lurus.`}
                </p>
              )}
              {results.map(facility => (
                <article
                  key={facility.id}
                  className={`rounded-xl border p-4 ${selected?.id === facility.id ? 'border-teal-600 bg-teal-50 dark:bg-teal-950' : 'border-slate-200 dark:border-slate-700'}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(facility);
                      if (browserKey) setMobilePane('map');
                    }}
                    className="min-h-11 w-full text-left cursor-pointer"
                  >
                    <span className="flex flex-wrap items-center gap-2 font-bold text-sm sm:text-base">
                      <span>{facility.name}</span>
                      {facility.dataSource === 'kemenkes_directory' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 dark:bg-teal-900/70 text-[#0F766E] dark:text-[#5EEAD4]">
                          Direktori Kemenkes RI
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block text-xs sm:text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                      {(facility.distanceMeters / 1000).toFixed(1)} km {isEn ? 'straight line' : 'garis lurus'}
                    </span>
                  </button>
                  {facility.address && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{facility.address}</p>}
                  <a
                    href={`https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: `${facility.lat},${facility.lng}`, destination_place_id: facility.id, ...(origin ? { origin: `${origin.lat},${origin.lng}` } : {}) })}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                  >
                    <Navigation className="h-4 w-4" aria-hidden="true" />
                    <span>{isEn ? 'Directions in Google Maps' : 'Lihat rute di Google Maps'}</span>
                  </a>
                </article>
              ))}
              {results.length > 0 && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>{isEn ? 'Powered by' : 'Data dari'}</span>
                  <img src="https://maps.gstatic.com/mapfiles/api-3/images/google_gray.svg" alt="Google" className="h-5 w-auto" />
                </div>
              )}
            </div>
          </div>

          <div className={`${mobilePane === 'map' ? 'flex' : 'hidden'} md:flex min-h-[300px] flex-1 flex-col border-t md:border-t-0 md:border-l border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800`}>
            {browserKey ? (
              <div className="relative flex-1 w-full h-full">
                <APIProvider apiKey={browserKey} version="weekly">
                  <Map
                    defaultCenter={{ lat: -2.5, lng: 118 }}
                    defaultZoom={4}
                    mapId={import.meta.env.VITE_GOOGLE_MAP_ID || 'DEMO_MAP_ID'}
                    style={{ width: '100%', height: '100%' }}
                    gestureHandling="cooperative"
                    onClick={mapClick}
                  >
                    {origin && (
                      <>
                        <MapCenter point={selected || origin} />
                        <AdvancedMarker position={origin} title={isEn ? 'Search origin' : 'Titik pencarian'}>
                          <div className="h-5 w-5 rounded-full border-4 border-white bg-blue-600 shadow" />
                        </AdvancedMarker>
                      </>
                    )}
                    {results.map(facility => (
                      <AdvancedMarker key={facility.id} position={facility} title={facility.name} onClick={() => setSelected(facility)}>
                        <MapPin className="h-8 w-8 fill-teal-600 text-white" />
                      </AdvancedMarker>
                    ))}
                  </Map>
                </APIProvider>
                <p className="sr-only">
                  {isEn
                    ? 'Use two fingers to pan or zoom the map on touch devices.'
                    : 'Gunakan dua jari untuk menggeser atau memperbesar peta pada layar sentuh.'}
                </p>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center p-8 text-center text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {isEn
                  ? 'In-app map is currently unavailable. You can still search an area or open Google Maps.'
                  : 'Peta dalam aplikasi belum tersedia. Kamu tetap dapat memilih wilayah atau membuka Google Maps.'}
              </div>
            )}
          </div>
        </div>
      </motion.section>
    </div>
  )}</AnimatePresence>, document.body);
}
