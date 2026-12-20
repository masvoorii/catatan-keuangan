// Konfigurasi aplikasi Catatan Keuangan (100% backward compatible dengan Firebase eksisting)

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyD5cX7eb4c4KHxTkuauKtIIrtcM7fk8NAs',
  authDomain: 'masvoorii-pk.firebaseapp.com',
  databaseURL: 'https://masvoorii-pk-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'masvoorii-pk',
  storageBucket: 'masvoorii-pk.firebasestorage.app',
  messagingSenderId: '390281515450',
  appId: '1:390281515450:web:fd8230f88885fcac414d83',
};

export const DB_ROOT = 'masvoorii_pk/users';
export const STORAGE_PREFIX = 'fachri_keuangan_uid_';
export const THEME_KEY = 'fachri_keuangan_theme';
export const RATES_CACHE_KEY = 'ck_market_rates_v1';
export const RATES_TTL_MS = 30 * 60 * 1000; // 30 menit

export const MONTHS_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export const MONTHS_FULL_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export const TROY_OZ_TO_GRAM = 31.1034768;

// Pemetaan warna legacy Tailwind class -> hex agar warna wallet lama tetap konsisten
export const WALLET_COLORS = [
  { id: 'bg-blue-500', label: 'Biru', hex: '#3b82f6' },
  { id: 'bg-emerald-500', label: 'Hijau', hex: '#10b981' },
  { id: 'bg-cyan-500', label: 'Cyan', hex: '#06b6d4' },
  { id: 'bg-pink-500', label: 'Pink', hex: '#ec4899' },
  { id: 'bg-indigo-500', label: 'Indigo', hex: '#6366f1' },
  { id: 'bg-amber-500', label: 'Kuning', hex: '#f59e0b' },
  { id: 'bg-violet-500', label: 'Ungu', hex: '#8b5cf6' },
  { id: 'bg-rose-500', label: 'Merah', hex: '#f43f5e' },
  { id: 'bg-teal-500', label: 'Teal', hex: '#14b8a6' },
];

export const WALLET_COLOR_HEX = Object.fromEntries(
  WALLET_COLORS.map((c) => [c.id, c.hex])
);

export function getWalletColorHex(colorKey) {
  if (!colorKey) return '#3b82f6';
  if (colorKey.startsWith('#')) return colorKey;
  return WALLET_COLOR_HEX[colorKey] || '#3b82f6';
}

export const EXPENSE_CATEGORIES = [
  { id: 'makan', label: 'Makan & Minum', icon: '🍽️', color: '#f97316' },
  { id: 'jajan', label: 'Jajan & Kopi', icon: '☕', color: '#eab308' },
  { id: 'transport', label: 'Transport & Bensin', icon: '🛵', color: '#3b82f6' },
  { id: 'belanja', label: 'Belanja & Kebutuhan', icon: '🛍️', color: '#ec4899' },
  { id: 'tagihan', label: 'Tagihan & Kuota', icon: '⚡', color: '#8b5cf6' },
  { id: 'hiburan', label: 'Hiburan & Jalan', icon: '🎮', color: '#06b6d4' },
  { id: 'kesehatan', label: 'Kesehatan', icon: '💊', color: '#10b981' },
  { id: 'keluarga', label: 'Keluarga & Teman', icon: '🤝', color: '#f43f5e' },
  { id: 'pendidikan', label: 'Tugas & Proyek', icon: '📚', color: '#6366f1' },
  { id: 'lainnya', label: 'Lainnya', icon: '📦', color: '#64748b' },
];

export const INCOME_CATEGORIES = [
  { id: 'gaji', label: 'Gaji & Uang Saku', icon: '💼', color: '#10b981' },
  { id: 'sampingan', label: 'Usaha & Sampingan', icon: '🛠️', color: '#06b6d4' },
  { id: 'kiriman', label: 'Kiriman Keluarga', icon: '💌', color: '#ec4899' },
  { id: 'hadiah', label: 'Hadiah & Refund', icon: '🎁', color: '#f59e0b' },
  { id: 'bunga', label: 'Bunga & Cashback', icon: '✨', color: '#8b5cf6' },
  { id: 'lainnya', label: 'Lainnya', icon: '💰', color: '#64748b' },
];

export const SYSTEM_CATEGORIES = [
  { id: 'transfer', label: 'Transfer', icon: '🔁', color: '#3b82f6' },
  { id: 'investasi', label: 'Valas & Emas', icon: '🪙', color: '#eab308' },
  { id: 'penyesuaian', label: 'Penyesuaian', icon: '⚖️', color: '#64748b' },
];

const ALL_CATEGORIES_MAP = new Map();
[...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES, ...SYSTEM_CATEGORIES].forEach((cat) => {
  if (!ALL_CATEGORIES_MAP.has(cat.id)) {
    ALL_CATEGORIES_MAP.set(cat.id, cat);
  }
});

export function getCategoryMeta(catId, txType = 'expense') {
  if (txType === 'transfer') return SYSTEM_CATEGORIES[0];
  if (txType === 'asset_buy' || txType === 'asset_sell') return SYSTEM_CATEGORIES[1];
  if (txType === 'income') {
    return INCOME_CATEGORIES.find((c) => c.id === catId)
      || ALL_CATEGORIES_MAP.get(catId)
      || INCOME_CATEGORIES[INCOME_CATEGORIES.length - 1];
  }
  return EXPENSE_CATEGORIES.find((c) => c.id === catId)
    || ALL_CATEGORIES_MAP.get(catId)
    || EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
}

export const SUPPORTED_ASSETS = [
  { code: 'USD', name: 'Dolar AS (USD)', symbol: 'US$', unit: 'USD', kind: 'fx', defaultRateIdr: 16200, decimals: 2, flag: '🇺🇸' },
  { code: 'SGD', name: 'Dolar Singapura (SGD)', symbol: 'S$', unit: 'SGD', kind: 'fx', defaultRateIdr: 12100, decimals: 2, flag: '🇸🇬' },
  { code: 'EUR', name: 'Euro (EUR)', symbol: '€', unit: 'EUR', kind: 'fx', defaultRateIdr: 17500, decimals: 2, flag: '🇪🇺' },
  { code: 'JPY', name: 'Yen Jepang (JPY)', symbol: '¥', unit: 'JPY', kind: 'fx', defaultRateIdr: 108, decimals: 0, flag: '🇯🇵' },
  { code: 'AUD', name: 'Dolar Australia (AUD)', symbol: 'A$', unit: 'AUD', kind: 'fx', defaultRateIdr: 10500, decimals: 2, flag: '🇦🇺' },
  { code: 'MYR', name: 'Ringgit Malaysia (MYR)', symbol: 'RM', unit: 'MYR', kind: 'fx', defaultRateIdr: 3650, decimals: 2, flag: '🇲🇾' },
  { code: 'XAU', name: 'Emas (Gram)', symbol: '', unit: 'g', kind: 'gold', defaultRateIdr: 1450000, decimals: 4, flag: '🥇' },
];

export function getAssetSpec(code) {
  return SUPPORTED_ASSETS.find((a) => a.code === code) || SUPPORTED_ASSETS[0];
}

// Kata kunci netral untuk auto-kategorisasi transaksi lama (non-destruktif).
// PENTING: Tidak memuat kategori/kata kunci sensitif terkait rokok/vape/tembakau.
const EXPENSE_RULES = [
  {
    category: 'transport',
    keywords: ['parkir', 'bensin', 'pertalite', 'pertamax', 'solar', 'gojek', 'gocar', 'grab', 'maxim', 'ojol', 'angkot', 'tol', 'tambal', 'servis motor', 'oli'],
  },
  {
    category: 'tagihan',
    keywords: ['listrik', 'token', 'kuota', 'pulsa', 'paket data', 'wifi', 'internet', 'google one', 'netflix', 'spotify', 'icloud', 'telegram', 'langganan', 'pdam', 'bpjs'],
  },
  {
    category: 'kesehatan',
    keywords: ['obat', 'apotek', 'dokter', 'klinik', 'rs ', 'rumah sakit', 'vitamin', 'masker', 'periksa'],
  },
  {
    category: 'pendidikan',
    keywords: ['print', 'ngeprint', 'fotokopi', 'buku', 'modul', 'kuliah', 'mikropal', 'komponen', 'jumper', 'robotika', 'arduino', 'kampus', 'alat tulis', 'atk'],
  },
  {
    category: 'makan',
    keywords: ['makan', 'nasi', 'nasgor', 'geprek', 'soto', 'pecel', 'bakso', 'mie ', 'mi ', 'ayam', 'rendang', 'bubur', 'sarapan', 'siomay', 'gyoza', 'mac n cheese', 'dapurina', 'lauk', 'warung', 'warteg'],
  },
  {
    category: 'jajan',
    keywords: ['kopi', 'kopken', 'americano', 'latte', 'espresso', 'mixue', 'matcha', 'es teh', 'es jeruk', 'lemon tea', 'lemonade', 'lemon squash', 'aqua', 'aquviva', 'crystaline', 'le minerale', 'minum', 'josu', 'extrajoss', 'gorengan', 'permen', 'snack', 'crackers', 'sosis', 'gabin', 'es krim', 'hottang', 'take it', 'ovomaltine', 'berry', 'mango', 'camel', 'sleek'],
  },
  {
    category: 'hiburan',
    keywords: ['selfie', 'cozy space', 'ngedate', 'bioskop', 'nonton', 'game', 'steam', 'ps4', 'tiktok', 'spotify', 'nongki', 'cafe', 'lintau'],
  },
  {
    category: 'keluarga',
    keywords: ['mama', 'papa', 'vivi', 'nenek', 'omah', 'qinan', 'dzaid', 'nabigh', 'bariq', 'jatah', 'minjem', 'pinjam', 'titip', 'paket mama', 'paket vivi', 'fostan', 'kado'],
  },
  {
    category: 'belanja',
    keywords: ['shopee', 'tokped', 'tokopedia', 'lazada', 'superindo', 'indomaret', 'alfamart', 'alfa ', 'belanjo', 'belanja', 'bumbu', 'irama baru', 'potong rambut', 'cukur', 'sabun', 'shampoo', 'baju', 'sepatu', 'kotak'],
  },
];

const INCOME_RULES = [
  { category: 'gaji', keywords: ['gaji', 'uang saku', 'bulanan', 'beasiswa', 'tunjangan'] },
  { category: 'sampingan', keywords: ['isi game', 'ps4', 'joki', 'freelance', 'projek', 'project', 'jual', 'order', 'komisi', 'proteus', 'qris isi'] },
  { category: 'kiriman', keywords: ['dari mama', 'dari papa', 'dari omah', 'dari nenek', 'dari qinan', 'kiriman', 'transfer masuk', 'duit masuk'] },
  { category: 'bunga', keywords: ['bunga', 'cashback', 'coins', 'koin', 'bonus', 'reward'] },
  { category: 'hadiah', keywords: ['hadiah', 'angpao', 'refund', 'kembalian', 'ganti'] },
];

export function inferCategory(tx) {
  if (!tx || typeof tx !== 'object') return 'lainnya';
  if (tx.type === 'transfer') return 'transfer';
  if (tx.type === 'asset_buy' || tx.type === 'asset_sell') return 'investasi';
  if (tx.isBalanceSync) return 'penyesuaian';
  if (tx.category && ALL_CATEGORIES_MAP.has(tx.category)) return tx.category;

  const note = String(tx.note || '').toLowerCase();
  if (!note) return 'lainnya';

  const isIncome = tx.type === 'income' || (tx.isBalanceSync && (tx.signedDelta ?? 0) > 0);
  if (isIncome) {
    for (const rule of INCOME_RULES) {
      if (rule.keywords.some((kw) => note.includes(kw))) return rule.category;
    }
    return 'lainnya';
  }

  if (note.includes('valas') || note.includes('dolar') || note.includes('usd') || note.includes('emas')) {
    return 'investasi';
  }
  if (note.includes('top up') || note.includes('topup') || note.includes('tuker cash') || note.includes('nuker cash')) {
    return 'transfer';
  }

  for (const rule of EXPENSE_RULES) {
    if (rule.keywords.some((kw) => note.includes(kw))) return rule.category;
  }
  return 'lainnya';
}

export const DEFAULT_USER_PRESETS = [];
