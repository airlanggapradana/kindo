import { distanceMeters, validCoordinates } from './puskesmas.ts';

export interface CuratedPuskesmasEntry {
  id: string;
  code: string; // Official Kemenkes Puskesmas code prefix
  name: string;
  address: string;
  regency: string;
  province: string;
  lat: number;
  lng: number;
  phone?: string;
}

/**
 * Curated official Kemenkes RI Puskesmas backup directory across major Indonesian
 * regions, used explicitly when Google Places API is unavailable or rate-limited.
 */
export const CURATED_PUSKESMAS_DIRECTORY: CuratedPuskesmasEntry[] = [
  // Jawa Tengah & DIY (Surakarta / UMS corridor & major cities)
  { id: 'kemenkes-33720101', code: 'P3372010101', name: 'Puskesmas Pajang', address: 'Jl. Sidoluhur No. 29, Pajang, Kec. Laweyan, Kota Surakarta', regency: 'Kota Surakarta', province: 'Jawa Tengah', lat: -7.5656, lng: 110.7852 },
  { id: 'kemenkes-33720102', code: 'P3372010102', name: 'Puskesmas Penumping', address: 'Jl. Dr. Rajiman No. 456, Penumping, Kec. Laweyan, Kota Surakarta', regency: 'Kota Surakarta', province: 'Jawa Tengah', lat: -7.5718, lng: 110.8081 },
  { id: 'kemenkes-33720501', code: 'P3372050101', name: 'Puskesmas Manahan', address: 'Jl. Sri Gunting VII No. 1, Manahan, Kec. Banjarsari, Kota Surakarta', regency: 'Kota Surakarta', province: 'Jawa Tengah', lat: -7.5542, lng: 110.8065 },
  { id: 'kemenkes-33111201', code: 'P3311120101', name: 'Puskesmas Kartasura', address: 'Jl. Raya Solo-Yogyakarta Km 10, Kartasura, Kab. Sukoharjo', regency: 'Kab. Sukoharjo', province: 'Jawa Tengah', lat: -7.5548, lng: 110.7429 },
  { id: 'kemenkes-33110901', code: 'P3311090101', name: 'Puskesmas Grogol', address: 'Jl. Raya Grogol No. 65, Grogol, Kab. Sukoharjo', regency: 'Kab. Sukoharjo', province: 'Jawa Tengah', lat: -7.6114, lng: 110.8165 },
  { id: 'kemenkes-33131201', code: 'P3313120101', name: 'Puskesmas Colomadu I', address: 'Jl. Adisucipto No. 142, Paulan, Colomadu, Kab. Karanganyar', regency: 'Kab. Karanganyar', province: 'Jawa Tengah', lat: -7.5349, lng: 110.7582 },
  { id: 'kemenkes-33740101', code: 'P3374010101', name: 'Puskesmas Pandanaran', address: 'Jl. Pandanaran No. 79, Mugassari, Kec. Semarang Selatan, Kota Semarang', regency: 'Kota Semarang', province: 'Jawa Tengah', lat: -6.9886, lng: 110.4152 },
  { id: 'kemenkes-34710101', code: 'P3471010101', name: 'Puskesmas Gondokusuman I', address: 'Jl. Tunjung No. 1, Baciro, Kec. Gondokusuman, Kota Yogyakarta', regency: 'Kota Yogyakarta', province: 'DI Yogyakarta', lat: -7.7915, lng: 110.3834 },
  { id: 'kemenkes-34040701', code: 'P3404070101', name: 'Puskesmas Depok I', address: 'Jl. Nanggulan, Maguwoharjo, Kec. Depok, Kab. Sleman', regency: 'Kab. Sleman', province: 'DI Yogyakarta', lat: -7.7681, lng: 110.4319 },

  // DKI Jakarta & Jawa Barat
  { id: 'kemenkes-31730101', code: 'P3173010101', name: 'Puskesmas Kecamatan Gambir', address: 'Jl. Tanah Abang I No. 10, Petojo Selatan, Gambir, Jakarta Pusat', regency: 'Jakarta Pusat', province: 'DKI Jakarta', lat: -6.1731, lng: 106.8195 },
  { id: 'kemenkes-31710701', code: 'P3171070101', name: 'Puskesmas Kecamatan Kebayoran Baru', address: 'Jl. Iskandarsyah Raya No. 105, Melawai, Kebayoran Baru, Jakarta Selatan', regency: 'Jakarta Selatan', province: 'DKI Jakarta', lat: -6.2454, lng: 106.8037 },
  { id: 'kemenkes-31720501', code: 'P3172050101', name: 'Puskesmas Kecamatan Matraman', address: 'Jl. Kebon Kelapa Raya No. 29B, Utan Kayu Selatan, Jakarta Timur', regency: 'Jakarta Timur', province: 'DKI Jakarta', lat: -6.2016, lng: 106.8673 },
  { id: 'kemenkes-32730101', code: 'P3273010101', name: 'Puskesmas Ibrahim Adjie', address: 'Jl. Ibrahim Adjie No. 88, Kiaracondong, Kota Bandung', regency: 'Kota Bandung', province: 'Jawa Barat', lat: -6.9277, lng: 107.6458 },
  { id: 'kemenkes-32760101', code: 'P3276010101', name: 'Puskesmas Pancoran Mas', address: 'Jl. Pemuda No. 2, Depok, Kec. Pancoran Mas, Kota Depok', regency: 'Kota Depok', province: 'Jawa Barat', lat: -6.4017, lng: 106.8186 },

  // Jawa Timur
  { id: 'kemenkes-35780101', code: 'P3578010101', name: 'Puskesmas Ketabang', address: 'Jl. Jaksa Agung Suprapto No. 10, Ketabang, Genteng, Kota Surabaya', regency: 'Kota Surabaya', province: 'Jawa Timur', lat: -7.2584, lng: 112.7495 },
  { id: 'kemenkes-35730101', code: 'P3573010101', name: 'Puskesmas Dinoyo', address: 'Jl. Keramik No. 2, Dinoyo, Kec. Lowokwaru, Kota Malang', regency: 'Kota Malang', province: 'Jawa Timur', lat: -7.9437, lng: 112.6114 },

  // Sumatera, Bali, Kalimantan, Sulawesi, NTB, Papua
  { id: 'kemenkes-12750101', code: 'P1275010101', name: 'Puskesmas Padang Bulan', address: 'Jl. Jamin Ginting No. 38, Padang Bulan, Medan Baru, Kota Medan', regency: 'Kota Medan', province: 'Sumatera Utara', lat: 3.5621, lng: 98.6562 },
  { id: 'kemenkes-16710101', code: 'P1671010101', name: 'Puskesmas Pembina Palembang', address: 'Jl. Ahmad Yani, Silaberanti, Seberang Ulu I, Kota Palembang', regency: 'Kota Palembang', province: 'Sumatera Selatan', lat: -3.0056, lng: 104.7745 },
  { id: 'kemenkes-51710101', code: 'P5171010101', name: 'Puskesmas I Denpasar Selatan', address: 'Jl. Gurita No. 8, Sesetan, Denpasar Selatan, Kota Denpasar', regency: 'Kota Denpasar', province: 'Bali', lat: -8.6989, lng: 115.2206 },
  { id: 'kemenkes-63710101', code: 'P6371010101', name: 'Puskesmas S. Parman', address: 'Jl. S. Parman Gg. Kalimantan No. 1, Banjarmasin Tengah, Kota Banjarmasin', regency: 'Kota Banjarmasin', province: 'Kalimantan Selatan', lat: -3.3142, lng: 114.5881 },
  { id: 'kemenkes-64710101', code: 'P6471010101', name: 'Puskesmas Klandasan Ilir', address: 'Jl. Jenderal Sudirman No. 20, Klandasan Ilir, Kota Balikpapan', regency: 'Kota Balikpapan', province: 'Kalimantan Timur', lat: -1.2756, lng: 116.8351 },
  { id: 'kemenkes-73710101', code: 'P7371010101', name: 'Puskesmas Jongaya', address: 'Jl. Andi Tonro No. 49, Jongaya, Tamalate, Kota Makassar', regency: 'Kota Makassar', province: 'Sulawesi Selatan', lat: -5.1642, lng: 119.4235 },
  { id: 'kemenkes-52710101', code: 'P5271010101', name: 'Puskesmas Mataram', address: 'Jl. Catur Warga No. 20A, Mataram Timur, Kota Mataram', regency: 'Kota Mataram', province: 'Nusa Tenggara Barat', lat: -8.5831, lng: 116.1088 },
  { id: 'kemenkes-91710101', code: 'P9171010101', name: 'Puskesmas Jayapura Utara', address: 'Jl. Sam Ratulangi No. 15, Bayangkara, Jayapura Utara, Kota Jayapura', regency: 'Kota Jayapura', province: 'Papua', lat: -2.5337, lng: 140.7181 },
];

export function searchCuratedPuskesmasDirectory(params: {
  lat?: number;
  lng?: number;
  radiusMeters?: number;
  query?: string;
  limit?: number;
}) {
  const limit = Math.max(1, Math.min(20, params.limit ?? 8));
  const q = (params.query || '').trim().toLowerCase();
  const hasOrigin = validCoordinates(params.lat, params.lng);
  const maxRadius = params.radiusMeters && Number.isFinite(params.radiusMeters) ? params.radiusMeters : 50000;

  let list = CURATED_PUSKESMAS_DIRECTORY.map((item) => {
    const dist = hasOrigin
      ? distanceMeters({ lat: params.lat!, lng: params.lng! }, { lat: item.lat, lng: item.lng })
      : null;
    return {
      ...item,
      distanceMeters: dist ?? 0,
      hasDistance: dist !== null,
      distance: dist !== null ? `${(dist / 1000).toFixed(1)} km` : null,
      dataSource: 'kemenkes_directory' as const,
      mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${item.name}, ${item.regency}`)}`,
    };
  });

  if (q) {
    const tokens = q.split(/\s+/).filter(Boolean);
    list = list.filter((item) => {
      const hay = `${item.name} ${item.address} ${item.regency} ${item.province} ${item.code}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });
  } else if (hasOrigin) {
    const within = list.filter((item) => item.distanceMeters <= maxRadius);
    // If none inside requested radius, return nearest regional curated facilities transparently
    list = within.length > 0 ? within : list;
  }

  if (hasOrigin) {
    list.sort((a, b) => a.distanceMeters - b.distanceMeters);
  } else {
    list.sort((a, b) => a.name.localeCompare(b.name));
  }

  return list.slice(0, limit);
}
