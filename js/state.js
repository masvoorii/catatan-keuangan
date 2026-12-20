// State management, normalisasi backward-compatible, anti-minus, transfer, split, & aset
import {
  STORAGE_PREFIX,
  WALLET_COLORS,
  getWalletColorHex,
  getAssetSpec,
  inferCategory,
} from './config.js';
import {
  getToday,
  getSuggestedPeriodLabel,
  getDaysUntilCycle,
  generateId,
} from './utils.js';
import { loadCachedRates, getAssetValuation } from './rates.js';

export const state = {
  currentUser: null,
  currentProfile: null,
  rates: loadCachedRates(),
  isRegistering: false,
  activeTab: 'beranda',
  filters: {
    period: 'active',
    type: 'all',
    category: 'all',
    account: 'all',
    search: '',
  },
  lastUndo: null,
};

let persistenceAdapter = {
  writeFull: async () => {},
  patchData: async () => {},
  onSyncError: () => {},
};

export function configurePersistence(adapter) {
  persistenceAdapter = { ...persistenceAdapter, ...adapter };
}

export function isSessionUnlocked() {
  return Boolean(state.currentUser && state.currentProfile);
}

export function getActiveProfile() {
  return state.currentProfile;
}

export function getCurrentData() {
  return state.currentProfile?.data || null;
}

export function createCustomEnvelopes(count = 4, amount = 100000) {
  const safeCount = Math.max(1, Math.min(8, Math.round(Number(count) || 4)));
  const safeAmt = Math.max(100, Math.round(Number(amount) || 100000));
  return Array.from({ length: safeCount }, (_, i) => ({
    id: i + 1,
    name: `Minggu ${i + 1}`,
    initial: safeAmt,
    balance: safeAmt,
    status: i === 0 ? 'active' : 'locked',
  }));
}

export function getBlankCanvasState(initialBalance = 0, periodLabel = '', includeCashWallet = true) {
  const bal = Math.max(0, Math.round(Number(initialBalance) || 0));
  const accounts = {
    utama: {
      id: 'utama',
      name: 'Wallet Utama',
      initial: bal,
      balance: bal,
      color: 'bg-blue-500',
    },
  };
  if (includeCashWallet) {
    accounts.dompet_fisik = {
      id: 'dompet_fisik',
      name: 'Dompet Fisik',
      initial: 0,
      balance: 0,
      color: 'bg-amber-500',
    };
  }
  return {
    periodLabel: periodLabel || getSuggestedPeriodLabel(''),
    bluAccountMain: 0,
    activeEnvelopeIndex: 0,
    rolloverBalance: 0,
    envelopes: [],
    accounts,
    transactions: [],
    archives: [],
    assets: [],
    presets: [],
    settings: {
      preventNegative: true,
      cycleStartDay: 1,
      monthlyBudget: 0,
      headline: null,
    },
  };
}

function normalizeTransaction(tx) {
  if (!tx || typeof tx !== 'object') return null;
  const rawType = tx.type;
  let type = 'expense';
  if (rawType === 'income' || rawType === 'expense' || rawType === 'transfer' || rawType === 'asset_buy' || rawType === 'asset_sell') {
    type = rawType;
  } else if (tx.isBalanceSync && typeof tx.signedDelta === 'number' && tx.signedDelta > 0) {
    type = 'income';
  }

  // Bersihkan envelopeIndex dengan aman (RTDB menghapus properti null menjadi undefined)
  let envelopeIndex = null;
  if (tx.envelopeIndex !== null && tx.envelopeIndex !== undefined && tx.envelopeIndex !== '') {
    const parsedIdx = Number(tx.envelopeIndex);
    if (Number.isInteger(parsedIdx) && parsedIdx >= 0) {
      envelopeIndex = parsedIdx;
    }
  }

  const normalized = {
    id: tx.id || generateId('tx'),
    type,
    accountKey: String(tx.accountKey || 'utama'),
    accountLabel: String(tx.accountLabel || ''),
    envelopeIndex,
    amount: Math.max(0, Math.round(Number(tx.amount) || 0)),
    date: tx.date || getToday(),
    note: String(tx.note || '').trim() || '(Tanpa catatan)',
  };

  if (tx.category) normalized.category = String(tx.category);
  if (tx.isBalanceSync) normalized.isBalanceSync = true;
  if (typeof tx.signedDelta === 'number') normalized.signedDelta = tx.signedDelta;
  if (tx.toAccountKey) normalized.toAccountKey = String(tx.toAccountKey);
  if (tx.toAccountLabel) normalized.toAccountLabel = String(tx.toAccountLabel);
  if (tx.toEnvelopeIndex !== null && tx.toEnvelopeIndex !== undefined) {
    const toIdx = Number(tx.toEnvelopeIndex);
    if (Number.isInteger(toIdx) && toIdx >= 0) normalized.toEnvelopeIndex = toIdx;
  }
  if (Number(tx.transferFee) > 0) normalized.transferFee = Math.round(Number(tx.transferFee));
  if (tx.splitGroupId) normalized.splitGroupId = String(tx.splitGroupId);
  if (tx.assetId) normalized.assetId = String(tx.assetId);
  if (tx.assetCode) normalized.assetCode = String(tx.assetCode);
  if (Number(tx.assetQty) > 0) normalized.assetQty = Number(tx.assetQty);
  if (typeof tx.realizedPnl === 'number') normalized.realizedPnl = Math.round(tx.realizedPnl);

  return normalized;
}

function normalizeAsset(a) {
  if (!a || typeof a !== 'object') return null;
  const spec = getAssetSpec(a.code || 'USD');
  return {
    id: String(a.id || generateId('asset')),
    code: spec.code,
    name: String(a.name || spec.name).trim(),
    quantity: Math.max(0, Number(a.quantity) || 0),
    costBasisIdr: Math.max(0, Math.round(Number(a.costBasisIdr) || 0)),
    customRateIdr: Math.max(0, Number(a.customRateIdr) || 0),
    spreadIdr: Number(a.spreadIdr) || 0,
    note: String(a.note || '').trim(),
    updatedAt: Number(a.updatedAt) || Date.now(),
  };
}

function normalizePreset(p) {
  if (!p || typeof p !== 'object') return null;
  return {
    id: String(p.id || generateId('pre')),
    label: String(p.label || p.note || 'Preset').trim(),
    type: p.type === 'income' ? 'income' : 'expense',
    accountKey: String(p.accountKey || ''),
    amount: Math.max(0, Math.round(Number(p.amount) || 0)),
    note: String(p.note || p.label || '').trim(),
    category: String(p.category || 'lainnya'),
  };
}

// Normalisasi profil 100% backward compatible tanpa menghapus atau mengubah saldo lama
export function normalizeProfile(raw, uid, fallbackName = 'User') {
  const base = raw && typeof raw === 'object' ? raw : {};
  const name = String(base.name || fallbackName).trim() || 'User';
  const rawData = base.data && typeof base.data === 'object' ? base.data : {};

  // Pertahankan accounts apa adanya (id, initial, balance, color Tailwind lama)
  const accounts = {};
  if (rawData.accounts && typeof rawData.accounts === 'object') {
    Object.entries(rawData.accounts).forEach(([key, acc], idx) => {
      if (!acc || typeof acc !== 'object') return;
      const id = String(acc.id || key);
      accounts[id] = {
        id,
        name: String(acc.name || id),
        initial: Number.isFinite(Number(acc.initial)) ? Math.round(Number(acc.initial)) : 0,
        balance: Number.isFinite(Number(acc.balance)) ? Math.round(Number(acc.balance)) : 0,
        color: acc.color || WALLET_COLORS[idx % WALLET_COLORS.length].id,
      };
    });
  }
  if (!Object.keys(accounts).length) {
    accounts.utama = { id: 'utama', name: 'Wallet Utama', initial: 0, balance: 0, color: 'bg-blue-500' };
  }

  const envelopes = Array.isArray(rawData.envelopes)
    ? rawData.envelopes.map((env, i) => ({
        id: env?.id ?? i + 1,
        name: String(env?.name || `Minggu ${i + 1}`),
        initial: Math.round(Number(env?.initial) || 0),
        balance: Math.round(Number(env?.balance) || 0),
        status: env?.status === 'active' || env?.status === 'completed' ? env.status : 'locked',
      }))
    : [];

  let activeEnvelopeIndex = Math.round(Number(rawData.activeEnvelopeIndex) || 0);
  if (envelopes.length) {
    activeEnvelopeIndex = Math.max(0, Math.min(envelopes.length - 1, activeEnvelopeIndex));
  } else {
    activeEnvelopeIndex = 0;
  }

  const transactions = Array.isArray(rawData.transactions)
    ? rawData.transactions.map(normalizeTransaction).filter(Boolean)
    : [];

  const archives = Array.isArray(rawData.archives)
    ? rawData.archives.map((arc) => ({
        id: String(arc?.id || generateId('arc')),
        label: String(arc?.label || 'Arsip'),
        archivedAt: arc?.archivedAt || '',
        transactions: Array.isArray(arc?.transactions)
          ? arc.transactions.map(normalizeTransaction).filter(Boolean)
          : [],
      }))
    : [];

  const assets = Array.isArray(rawData.assets)
    ? rawData.assets.map(normalizeAsset).filter(Boolean)
    : [];

  const presets = Array.isArray(rawData.presets)
    ? rawData.presets.map(normalizePreset).filter(Boolean)
    : [];

  const rawSettings = rawData.settings && typeof rawData.settings === 'object' ? rawData.settings : {};
  const rawHeadline = rawSettings.headline && typeof rawSettings.headline === 'object'
    ? rawSettings.headline
    : null;
  const headline = rawHeadline
    ? {
        main: typeof rawHeadline.main === 'string' && rawHeadline.main.trim() ? rawHeadline.main.trim() : 'net_worth',
        slots: Array.isArray(rawHeadline.slots) && rawHeadline.slots.length === 3
          ? rawHeadline.slots.map((s) => (typeof s === 'string' ? s.trim() : ''))
          : null,
      }
    : null;
  const settings = {
    preventNegative: rawSettings.preventNegative !== false,
    cycleStartDay: Math.max(1, Math.min(28, Math.round(Number(rawSettings.cycleStartDay) || 1))),
    monthlyBudget: Math.max(0, Math.round(Number(rawSettings.monthlyBudget) || 0)),
    headline,
  };

  return {
    uid: uid || base.uid || '',
    name,
    data: {
      periodLabel: String(rawData.periodLabel || getSuggestedPeriodLabel('')).trim(),
      bluAccountMain: Number(rawData.bluAccountMain) || 0,
      activeEnvelopeIndex,
      rolloverBalance: Math.round(Number(rawData.rolloverBalance) || 0),
      envelopes,
      accounts,
      transactions,
      archives,
      assets,
      presets,
      settings,
    },
  };
}

export function validateImportPayload(imported) {
  if (!imported || typeof imported !== 'object') {
    return { ok: false, error: 'File JSON bukan objek yang valid.' };
  }
  const candidate = imported?.data && typeof imported.data === 'object'
    ? imported
    : imported?.accounts && typeof imported.accounts === 'object'
    ? { name: state.currentProfile?.name || 'User', data: imported }
    : imported?.profiles && typeof imported.profiles === 'object'
    ? Object.values(imported.profiles)[0]
    : null;

  if (!candidate || !candidate.data || typeof candidate.data !== 'object') {
    return { ok: false, error: 'Struktur backup tidak dikenali (field data/accounts tidak ditemukan).' };
  }
  const hasAccounts = candidate.data.accounts && typeof candidate.data.accounts === 'object';
  const hasTx = Array.isArray(candidate.data.transactions);
  if (!hasAccounts && !hasTx) {
    return { ok: false, error: 'File JSON tidak memiliki data wallet maupun transaksi.' };
  }
  return {
    ok: true,
    rawProfile: candidate,
    summary: {
      walletCount: hasAccounts ? Object.keys(candidate.data.accounts).length : 0,
      txCount: hasTx ? candidate.data.transactions.length : 0,
      archiveCount: Array.isArray(candidate.data.archives) ? candidate.data.archives.length : 0,
      assetCount: Array.isArray(candidate.data.assets) ? candidate.data.assets.length : 0,
      periodLabel: candidate.data.periodLabel || '-',
    },
  };
}

export function loadCachedProfile(uid, fallbackName) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + uid);
    if (raw) return normalizeProfile(JSON.parse(raw), uid, fallbackName);
  } catch {}
  return normalizeProfile({ name: fallbackName, data: getBlankCanvasState(0) }, uid, fallbackName);
}

export function saveCachedProfileLocal() {
  if (!isSessionUnlocked()) return;
  try {
    localStorage.setItem(STORAGE_PREFIX + state.currentUser.uid, JSON.stringify(state.currentProfile));
  } catch {}
}

export function saveState(changedKeys = null) {
  if (!isSessionUnlocked()) return;
  saveCachedProfileLocal();
  const uid = state.currentUser.uid;
  const data = state.currentProfile.data;

  if (Array.isArray(changedKeys) && changedKeys.length > 0) {
    const patch = {};
    changedKeys.forEach((key) => {
      if (key in data) patch[key] = data[key];
    });
    persistenceAdapter.patchData(uid, patch).catch((err) => persistenceAdapter.onSyncError(err));
  } else {
    persistenceAdapter.writeFull(uid, state.currentProfile).catch((err) => persistenceAdapter.onSyncError(err));
  }
}

// --- Helper saldo & transaksi ---

export function getTxSignedDelta(tx) {
  if (!tx) return 0;
  if (tx.isBalanceSync && typeof tx.signedDelta === 'number') return tx.signedDelta;
  if (tx.type === 'income' || tx.type === 'asset_sell') return Number(tx.amount) || 0;
  if (tx.type === 'transfer') return 0; // netral pada total arus kas
  return -(Number(tx.amount) || 0);
}

export function getAccountBalance(data, accountKey, envelopeIndex = null) {
  if (!data) return 0;
  if (accountKey === 'amplop_aktif') {
    if (!data.envelopes?.length) return 0;
    const idx = envelopeIndex !== null && envelopeIndex !== undefined
      ? Number(envelopeIndex)
      : data.activeEnvelopeIndex;
    if (!Number.isInteger(idx) || idx < 0 || idx >= data.envelopes.length) return null;
    return data.envelopes[idx].balance;
  }
  if (accountKey === 'rollover') return data.rolloverBalance || 0;
  if (data.accounts?.[accountKey]) return data.accounts[accountKey].balance;
  return null;
}

export function getAccountLabel(data, accountKey, envelopeIndex = null, fallbackLabel = '') {
  if (accountKey === 'amplop_aktif') {
    if (envelopeIndex !== null && envelopeIndex !== undefined && Number.isInteger(Number(envelopeIndex))) {
      const env = data?.envelopes?.[Number(envelopeIndex)];
      return env ? `Amplop ${env.name}` : `Amplop Minggu ${Number(envelopeIndex) + 1}`;
    }
    return 'Amplop Tunai';
  }
  if (accountKey === 'rollover') return 'Rollover';
  return data?.accounts?.[accountKey]?.name || fallbackLabel || accountKey;
}

export function applyBalanceDelta(data, accountKey, delta, envelopeIndex = null) {
  if (!delta || !data) return false;
  if (accountKey === 'amplop_aktif') {
    if (!data.envelopes?.length) return false;
    const idx = envelopeIndex !== null && envelopeIndex !== undefined
      ? Number(envelopeIndex)
      : data.activeEnvelopeIndex;
    if (!Number.isInteger(idx) || idx < 0 || idx >= data.envelopes.length) return false;
    data.envelopes[idx].balance = Math.round(data.envelopes[idx].balance + delta);
    return true;
  }
  if (accountKey === 'rollover') {
    data.rolloverBalance = Math.round((data.rolloverBalance || 0) + delta);
    return true;
  }
  if (data.accounts?.[accountKey]) {
    data.accounts[accountKey].balance = Math.round(data.accounts[accountKey].balance + delta);
    return true;
  }
  return false;
}

export function canDeduct(data, accountKey, amount, envelopeIndex = null) {
  const safeAmt = Math.max(0, Math.round(Number(amount) || 0));
  const available = getAccountBalance(data, accountKey, envelopeIndex);
  if (available === null) {
    return { ok: false, available: 0, shortage: safeAmt, missingAccount: true };
  }
  if (data.settings?.preventNegative === false) {
    return { ok: true, available, shortage: 0, missingAccount: false };
  }
  const shortage = Math.max(0, safeAmt - available);
  return { ok: shortage === 0, available, shortage, missingAccount: false };
}

export function hasCashWallet(data) {
  if (!data?.accounts) return false;
  return Object.values(data.accounts).some((acc) =>
    /dompet fisik|tunai|\bcash\b/i.test(acc.name || '') || acc.id === 'dompet_fisik'
  );
}

export function ensureCashWallet(data) {
  if (hasCashWallet(data)) return { ok: false, error: 'Wallet Dompet Fisik / Tunai sudah ada.' };
  const id = data.accounts.dompet_fisik ? generateId('w') : 'dompet_fisik';
  data.accounts[id] = {
    id,
    name: 'Dompet Fisik',
    initial: 0,
    balance: 0,
    color: 'bg-amber-500',
  };
  return { ok: true, wallet: data.accounts[id] };
}

export function cloneDataForUndo(data) {
  return JSON.parse(JSON.stringify({
    accounts: data.accounts,
    envelopes: data.envelopes,
    activeEnvelopeIndex: data.activeEnvelopeIndex,
    rolloverBalance: data.rolloverBalance,
    transactions: data.transactions,
    assets: data.assets,
  }));
}

export function restoreUndoSnapshot(snapshot) {
  const data = getCurrentData();
  if (!data || !snapshot) return false;
  data.accounts = snapshot.accounts;
  data.envelopes = snapshot.envelopes;
  data.activeEnvelopeIndex = snapshot.activeEnvelopeIndex;
  data.rolloverBalance = snapshot.rolloverBalance;
  data.transactions = snapshot.transactions;
  data.assets = snapshot.assets;
  saveState(['accounts', 'envelopes', 'activeEnvelopeIndex', 'rolloverBalance', 'transactions', 'assets']);
  return true;
}

// --- Mutasi Transaksi (Atomik + Anti-Minus) ---

export function addExpenseOrIncome(data, payload) {
  const type = payload.type === 'income' ? 'income' : 'expense';
  const accountKey = payload.accountKey;
  const amount = Math.round(Number(payload.amount) || 0);
  const date = payload.date || getToday();
  const note = String(payload.note || '').trim();
  const category = payload.category || inferCategory({ type, note });

  if (!amount || amount <= 0) return { ok: false, error: 'Nominal harus lebih dari Rp0.' };
  if (!note) return { ok: false, error: 'Catatan wajib diisi.' };

  const envIdx = accountKey === 'amplop_aktif' ? data.activeEnvelopeIndex : null;
  if (accountKey === 'amplop_aktif' && !data.envelopes?.length) {
    return { ok: false, error: 'Amplop mingguan belum aktif.' };
  }

  // Dukungan Split Pembayaran (2 sumber dana untuk pengeluaran)
  const useSplit = type === 'expense' && payload.split && payload.split.accountKey && Number(payload.split.amount) > 0;
  if (useSplit) {
    const secondKey = payload.split.accountKey;
    const secondAmount = Math.round(Number(payload.split.amount) || 0);
    const firstAmount = amount - secondAmount;

    if (firstAmount <= 0 || secondAmount <= 0) {
      return { ok: false, error: 'Nominal split harus lebih dari Rp0 di kedua sumber.' };
    }
    if (secondKey === accountKey) {
      return { ok: false, error: 'Sumber pembayaran kedua harus berbeda dari sumber pertama.' };
    }

    const secondEnvIdx = secondKey === 'amplop_aktif' ? data.activeEnvelopeIndex : null;
    const check1 = canDeduct(data, accountKey, firstAmount, envIdx);
    if (!check1.ok) {
      return {
        ok: false,
        error: `Saldo ${getAccountLabel(data, accountKey, envIdx)} tidak cukup (tersedia Rp${check1.available.toLocaleString('id-ID')}).`,
      };
    }
    const check2 = canDeduct(data, secondKey, secondAmount, secondEnvIdx);
    if (!check2.ok) {
      return {
        ok: false,
        error: `Saldo ${getAccountLabel(data, secondKey, secondEnvIdx)} tidak cukup (tersedia Rp${check2.available.toLocaleString('id-ID')}).`,
      };
    }

    const splitGroupId = generateId('spl');
    const tx1 = {
      id: generateId('tx'),
      type: 'expense',
      accountKey,
      accountLabel: getAccountLabel(data, accountKey, envIdx),
      envelopeIndex: envIdx,
      amount: firstAmount,
      date,
      note,
      category,
      splitGroupId,
    };
    const tx2 = {
      id: generateId('tx'),
      type: 'expense',
      accountKey: secondKey,
      accountLabel: getAccountLabel(data, secondKey, secondEnvIdx),
      envelopeIndex: secondEnvIdx,
      amount: secondAmount,
      date,
      note,
      category,
      splitGroupId,
    };
    applyBalanceDelta(data, accountKey, -firstAmount, envIdx);
    applyBalanceDelta(data, secondKey, -secondAmount, secondEnvIdx);
    data.transactions.unshift(tx2, tx1);
    return { ok: true, created: [tx1, tx2], changedKeys: ['accounts', 'envelopes', 'rolloverBalance', 'transactions'] };
  }

  // Transaksi tunggal
  if (type === 'expense') {
    const check = canDeduct(data, accountKey, amount, envIdx);
    if (!check.ok) {
      return {
        ok: false,
        shortage: check.shortage,
        available: check.available,
        error: `Saldo ${getAccountLabel(data, accountKey, envIdx)} tidak cukup. Tersedia Rp${check.available.toLocaleString('id-ID')}, kurang Rp${check.shortage.toLocaleString('id-ID')}.`,
      };
    }
  } else if (getAccountBalance(data, accountKey, envIdx) === null) {
    return { ok: false, error: 'Wallet tujuan tidak ditemukan.' };
  }

  const tx = {
    id: generateId('tx'),
    type,
    accountKey,
    accountLabel: getAccountLabel(data, accountKey, envIdx),
    envelopeIndex: envIdx,
    amount,
    date,
    note,
    category,
  };
  applyBalanceDelta(data, accountKey, type === 'income' ? amount : -amount, envIdx);
  data.transactions.unshift(tx);
  return { ok: true, created: [tx], changedKeys: ['accounts', 'envelopes', 'rolloverBalance', 'transactions'] };
}

export function addTransfer(data, { fromKey, toKey, amount, fee = 0, date, note }) {
  const safeAmt = Math.round(Number(amount) || 0);
  const safeFee = Math.max(0, Math.round(Number(fee) || 0));
  if (!safeAmt || safeAmt <= 0) return { ok: false, error: 'Nominal transfer harus lebih dari Rp0.' };
  if (!fromKey || !toKey) return { ok: false, error: 'Pilih wallet asal dan tujuan.' };
  if (fromKey === toKey) return { ok: false, error: 'Wallet asal dan tujuan tidak boleh sama.' };

  const fromEnvIdx = fromKey === 'amplop_aktif' ? data.activeEnvelopeIndex : null;
  const toEnvIdx = toKey === 'amplop_aktif' ? data.activeEnvelopeIndex : null;

  if (getAccountBalance(data, toKey, toEnvIdx) === null) {
    return { ok: false, error: 'Wallet tujuan tidak ditemukan.' };
  }

  const totalOut = safeAmt + safeFee;
  const check = canDeduct(data, fromKey, totalOut, fromEnvIdx);
  if (!check.ok) {
    return {
      ok: false,
      shortage: check.shortage,
      available: check.available,
      error: `Saldo ${getAccountLabel(data, fromKey, fromEnvIdx)} tidak cukup untuk transfer + biaya (tersedia Rp${check.available.toLocaleString('id-ID')}).`,
    };
  }

  const fromLabel = getAccountLabel(data, fromKey, fromEnvIdx);
  const toLabel = getAccountLabel(data, toKey, toEnvIdx);
  const finalNote = String(note || '').trim() || `Transfer ${fromLabel} → ${toLabel}`;

  applyBalanceDelta(data, fromKey, -totalOut, fromEnvIdx);
  applyBalanceDelta(data, toKey, safeAmt, toEnvIdx);

  const tx = {
    id: generateId('tx'),
    type: 'transfer',
    accountKey: fromKey,
    accountLabel: fromLabel,
    envelopeIndex: fromEnvIdx,
    toAccountKey: toKey,
    toAccountLabel: toLabel,
    toEnvelopeIndex: toEnvIdx,
    amount: safeAmt,
    transferFee: safeFee || undefined,
    date: date || getToday(),
    note: finalNote,
    category: 'transfer',
  };
  if (!safeFee) delete tx.transferFee;
  data.transactions.unshift(tx);
  return { ok: true, created: tx, changedKeys: ['accounts', 'envelopes', 'rolloverBalance', 'transactions'] };
}

export function transferRollover(data, { targetAccountKey, amount, note, date }) {
  const safeAmt = Math.round(Number(amount) || 0);
  if (!safeAmt || safeAmt <= 0) return { ok: false, error: 'Nominal harus lebih dari Rp0.' };
  if (!targetAccountKey || targetAccountKey === 'rollover') {
    return { ok: false, error: 'Pilih wallet tujuan yang valid.' };
  }
  return addTransfer(data, {
    fromKey: 'rollover',
    toKey: targetAccountKey,
    amount: safeAmt,
    fee: 0,
    date: date || getToday(),
    note: String(note || '').trim() || `Pindah Rollover ke ${getAccountLabel(data, targetAccountKey)}`,
  });
}

// --- Mutasi Aset Valas & Emas ---

export function buyOrRecordAsset(data, {
  existingOnly = false,
  walletKey = null,
  assetId = null,
  code = 'USD',
  name = '',
  quantity = 0,
  totalIdr = 0,
  customRateIdr = 0,
  date,
  note = '',
}) {
  const safeQty = Number(quantity);
  const safeTotal = Math.round(Number(totalIdr) || 0);
  if (!Number.isFinite(safeQty) || safeQty <= 0) {
    return { ok: false, error: 'Jumlah aset harus lebih dari 0.' };
  }
  if (!Number.isFinite(safeTotal) || safeTotal < 0) {
    return { ok: false, error: 'Nominal modal (Rp) tidak valid.' };
  }
  if (!existingOnly && safeTotal <= 0) {
    return { ok: false, error: 'Total pembelian (Rp) harus lebih dari Rp0.' };
  }
  if (!existingOnly) {
    const check = canDeduct(data, walletKey, safeTotal, walletKey === 'amplop_aktif' ? data.activeEnvelopeIndex : null);
    if (!check.ok) {
      return {
        ok: false,
        error: `Saldo ${getAccountLabel(data, walletKey)} tidak cukup (tersedia Rp${check.available.toLocaleString('id-ID')}).`,
      };
    }
  }

  if (!Array.isArray(data.assets)) data.assets = [];
  let asset = assetId ? data.assets.find((a) => a.id === assetId) : null;
  const spec = getAssetSpec(asset ? asset.code : code);

  if (!asset) {
    asset = {
      id: generateId('asset'),
      code: spec.code,
      name: String(name || spec.name).trim(),
      quantity: 0,
      costBasisIdr: 0,
      customRateIdr: Math.max(0, Number(customRateIdr) || 0),
      spreadIdr: 0,
      note: String(note || '').trim(),
      updatedAt: Date.now(),
    };
    data.assets.push(asset);
  } else {
    if (customRateIdr > 0) asset.customRateIdr = Number(customRateIdr);
    if (name && name.trim()) asset.name = name.trim();
    asset.updatedAt = Date.now();
  }

  asset.quantity = Number((asset.quantity + safeQty).toFixed(6));
  asset.costBasisIdr = Math.round(asset.costBasisIdr + safeTotal);

  const changedKeys = ['assets'];
  if (!existingOnly) {
    const envIdx = walletKey === 'amplop_aktif' ? data.activeEnvelopeIndex : null;
    applyBalanceDelta(data, walletKey, -safeTotal, envIdx);
    const tx = {
      id: generateId('tx'),
      type: 'asset_buy',
      accountKey: walletKey,
      accountLabel: getAccountLabel(data, walletKey, envIdx),
      envelopeIndex: envIdx,
      amount: safeTotal,
      date: date || getToday(),
      note: String(note || '').trim() || `Beli ${asset.name} (${safeQty} ${spec.unit})`,
      category: 'investasi',
      assetId: asset.id,
      assetCode: asset.code,
      assetQty: safeQty,
    };
    data.transactions.unshift(tx);
    changedKeys.push('accounts', 'envelopes', 'rolloverBalance', 'transactions');
  }

  return { ok: true, asset, changedKeys };
}

export function sellAsset(data, { assetId, walletKey, quantity, totalIdr, date, note = '' }) {
  const asset = (data.assets || []).find((a) => a.id === assetId);
  if (!asset) return { ok: false, error: 'Aset tidak ditemukan.' };
  const safeQty = Number(quantity);
  const safeTotal = Math.round(Number(totalIdr) || 0);
  if (!Number.isFinite(safeQty) || safeQty <= 0) {
    return { ok: false, error: 'Jumlah jual harus lebih dari 0.' };
  }
  if (safeQty > asset.quantity + 1e-9) {
    return { ok: false, error: `Jumlah melebihi kepemilikan (${asset.quantity}).` };
  }
  if (!safeTotal || safeTotal <= 0) {
    return { ok: false, error: 'Hasil penjualan (Rp) harus lebih dari Rp0.' };
  }
  const envIdx = walletKey === 'amplop_aktif' ? data.activeEnvelopeIndex : null;
  if (getAccountBalance(data, walletKey, envIdx) === null) {
    return { ok: false, error: 'Wallet tujuan tidak ditemukan.' };
  }

  // Average cost basis reduction
  const ratio = asset.quantity > 0 ? Math.min(1, safeQty / asset.quantity) : 0;
  const costReduced = Math.round(asset.costBasisIdr * ratio);
  const realizedPnl = safeTotal - costReduced;
  const remainingQty = Math.max(0, Number((asset.quantity - safeQty).toFixed(6)));
  asset.quantity = remainingQty;
  asset.costBasisIdr = Math.max(0, asset.costBasisIdr - costReduced);
  asset.updatedAt = Date.now();

  applyBalanceDelta(data, walletKey, safeTotal, envIdx);

  const spec = getAssetSpec(asset.code);
  const tx = {
    id: generateId('tx'),
    type: 'asset_sell',
    accountKey: walletKey,
    accountLabel: getAccountLabel(data, walletKey, envIdx),
    envelopeIndex: envIdx,
    amount: safeTotal,
    date: date || getToday(),
    note: String(note || '').trim() || `Jual ${asset.name} (${safeQty} ${spec.unit})`,
    category: 'investasi',
    assetId: asset.id,
    assetCode: asset.code,
    assetQty: safeQty,
    realizedPnl,
  };
  data.transactions.unshift(tx);
  return {
    ok: true,
    asset,
    realizedPnl,
    changedKeys: ['assets', 'accounts', 'envelopes', 'rolloverBalance', 'transactions'],
  };
}

// --- Edit & Hapus Transaksi (Dengan Validasi Anti-Minus & Guard Amplop) ---

export function editTransaction(data, txId, updatedFields) {
  const idx = data.transactions.findIndex((t) => t.id === txId);
  if (idx === -1) return { ok: false, error: 'Transaksi tidak ditemukan.' };
  const oldTx = data.transactions[idx];

  const newType = updatedFields.type || oldTx.type;
  const newAccountKey = updatedFields.accountKey || oldTx.accountKey;
  const newAmount = Math.round(Number(updatedFields.amount) || 0);
  const newDate = updatedFields.date || oldTx.date;
  const newNote = String(updatedFields.note || '').trim();
  const newCategory = updatedFields.category || oldTx.category || inferCategory({ type: newType, note: newNote });
  const newToAccountKey = updatedFields.toAccountKey || oldTx.toAccountKey || null;
  const newFee = newType === 'transfer' ? Math.max(0, Math.round(Number(updatedFields.transferFee) || 0)) : 0;

  if (!newAmount || newAmount <= 0) return { ok: false, error: 'Nominal harus lebih dari Rp0.' };
  if (!newNote) return { ok: false, error: 'Catatan wajib diisi.' };
  if (newType === 'transfer' && (!newToAccountKey || newToAccountKey === newAccountKey)) {
    return { ok: false, error: 'Wallet asal dan tujuan transfer harus berbeda.' };
  }

  // Hitung rollback saldo lama
  const oldEnvIdx = oldTx.envelopeIndex;
  const newEnvIdx = newAccountKey === 'amplop_aktif'
    ? (oldTx.accountKey === 'amplop_aktif' && oldEnvIdx !== null ? oldEnvIdx : data.activeEnvelopeIndex)
    : null;

  // Simulasi perubahan di salinan sementara untuk cek anti-minus sebelum commit
  const simulated = cloneDataForUndo(data);
  if (oldTx.type === 'transfer') {
    const oldOut = oldTx.amount + (oldTx.transferFee || 0);
    applyBalanceDelta(simulated, oldTx.accountKey, oldOut, oldEnvIdx);
    applyBalanceDelta(simulated, oldTx.toAccountKey, -oldTx.amount, oldTx.toEnvelopeIndex);
  } else {
    applyBalanceDelta(simulated, oldTx.accountKey, -getTxSignedDelta(oldTx), oldEnvIdx);
  }

  // Terapkan baru di simulasi
  if (newType === 'transfer') {
    const toEnvIdx = newToAccountKey === 'amplop_aktif' ? (oldTx.toEnvelopeIndex ?? data.activeEnvelopeIndex) : null;
    applyBalanceDelta(simulated, newAccountKey, -(newAmount + newFee), newEnvIdx);
    applyBalanceDelta(simulated, newToAccountKey, newAmount, toEnvIdx);
  } else if (newType === 'income' || newType === 'asset_sell') {
    applyBalanceDelta(simulated, newAccountKey, newAmount, newEnvIdx);
  } else {
    applyBalanceDelta(simulated, newAccountKey, -newAmount, newEnvIdx);
  }

  if (data.settings?.preventNegative !== false) {
    const negativeWallet = Object.values(simulated.accounts).find((w) => w.balance < 0);
    const negativeEnv = simulated.envelopes.find((e) => e.balance < 0);
    if (negativeWallet) {
      return { ok: false, error: `Perubahan ditolak: saldo ${negativeWallet.name} akan menjadi minus.` };
    }
    if (negativeEnv) {
      return { ok: false, error: `Perubahan ditolak: saldo ${negativeEnv.name} akan menjadi minus.` };
    }
    if (simulated.rolloverBalance < 0) {
      return { ok: false, error: 'Perubahan ditolak: saldo Rollover akan menjadi minus.' };
    }
  }

  // Commit simulasi
  data.accounts = simulated.accounts;
  data.envelopes = simulated.envelopes;
  data.rolloverBalance = simulated.rolloverBalance;

  const updatedTx = {
    ...oldTx,
    type: newType,
    accountKey: newAccountKey,
    accountLabel: getAccountLabel(data, newAccountKey, newEnvIdx, oldTx.accountLabel),
    envelopeIndex: newEnvIdx,
    amount: newAmount,
    date: newDate,
    note: newNote,
    category: newCategory,
  };
  delete updatedTx.isBalanceSync;
  delete updatedTx.signedDelta;

  if (newType === 'transfer') {
    const toEnvIdx = newToAccountKey === 'amplop_aktif' ? (oldTx.toEnvelopeIndex ?? data.activeEnvelopeIndex) : null;
    updatedTx.toAccountKey = newToAccountKey;
    updatedTx.toAccountLabel = getAccountLabel(data, newToAccountKey, toEnvIdx, oldTx.toAccountLabel);
    updatedTx.toEnvelopeIndex = toEnvIdx;
    if (newFee > 0) updatedTx.transferFee = newFee;
    else delete updatedTx.transferFee;
  } else {
    delete updatedTx.toAccountKey;
    delete updatedTx.toAccountLabel;
    delete updatedTx.toEnvelopeIndex;
    delete updatedTx.transferFee;
  }

  data.transactions[idx] = updatedTx;
  return { ok: true, tx: updatedTx, changedKeys: ['accounts', 'envelopes', 'rolloverBalance', 'transactions'] };
}

export function deleteTransaction(data, txId) {
  const tx = data.transactions.find((t) => t.id === txId);
  if (!tx) return { ok: false, error: 'Transaksi tidak ditemukan.' };

  const snapshot = cloneDataForUndo(data);
  const simulated = cloneDataForUndo(data);

  if (tx.type === 'transfer') {
    applyBalanceDelta(simulated, tx.accountKey, tx.amount + (tx.transferFee || 0), tx.envelopeIndex);
    applyBalanceDelta(simulated, tx.toAccountKey, -tx.amount, tx.toEnvelopeIndex);
  } else {
    applyBalanceDelta(simulated, tx.accountKey, -getTxSignedDelta(tx), tx.envelopeIndex);
  }

  if (data.settings?.preventNegative !== false) {
    const negW = Object.values(simulated.accounts).find((w) => w.balance < 0);
    const negE = simulated.envelopes.find((e) => e.balance < 0);
    if (negW) {
      return { ok: false, error: `Tidak bisa hapus: saldo ${negW.name} akan menjadi minus.` };
    }
    if (negE) {
      return { ok: false, error: `Tidak bisa hapus: saldo ${negE.name} akan menjadi minus.` };
    }
    if (simulated.rolloverBalance < 0) {
      return { ok: false, error: 'Tidak bisa hapus: saldo Rollover akan menjadi minus.' };
    }
  }

  data.accounts = simulated.accounts;
  data.envelopes = simulated.envelopes;
  data.rolloverBalance = simulated.rolloverBalance;
  data.transactions = data.transactions.filter((t) => t.id !== txId);

  return {
    ok: true,
    deleted: tx,
    undoSnapshot: snapshot,
    changedKeys: ['accounts', 'envelopes', 'rolloverBalance', 'transactions'],
  };
}

// --- Bulan Baru & Arsip ---

export function archivePreviousTransactions(data) {
  if (!Array.isArray(data.transactions) || data.transactions.length === 0) return;
  if (!Array.isArray(data.archives)) data.archives = [];
  const oldLabel = (data.periodLabel || 'Periode Sebelumnya').trim();
  const existingIdx = data.archives.findIndex((a) => a.label.toLowerCase() === oldLabel.toLowerCase());
  if (existingIdx !== -1) {
    data.archives[existingIdx].transactions = [
      ...data.transactions,
      ...(data.archives[existingIdx].transactions || []),
    ];
    data.archives[existingIdx].archivedAt = getToday();
  } else {
    data.archives.unshift({
      id: generateId('arc'),
      label: oldLabel,
      archivedAt: getToday(),
      transactions: [...data.transactions],
    });
  }
}

export function startNewMonth(profile, { label, mode = 'same_reset', freshBalance = 0, resetEnvelopes = true }) {
  const data = profile.data;
  archivePreviousTransactions(data);
  const preservedArchives = data.archives || [];
  const preservedAssets = data.assets || [];
  const preservedPresets = data.presets || [];
  const preservedSettings = data.settings || { preventNegative: true, cycleStartDay: 1, monthlyBudget: 0 };

  if (mode === 'fresh') {
    profile.data = {
      ...getBlankCanvasState(freshBalance, label, true),
      archives: preservedArchives,
      assets: preservedAssets,
      presets: preservedPresets,
      settings: preservedSettings,
    };
    return;
  }

  if (mode === 'same_rollover') {
    Object.values(data.accounts).forEach((w) => {
      w.initial = w.balance;
    });
    data.transactions = [];
    data.periodLabel = label;
    if (resetEnvelopes && data.envelopes?.length) {
      const count = data.envelopes.length;
      const amt = data.envelopes[0]?.initial || 100000;
      const leftover = data.envelopes.reduce((s, e) => s + Math.max(0, e.balance), 0);
      data.rolloverBalance = Math.round((data.rolloverBalance || 0) + leftover);
      data.envelopes = createCustomEnvelopes(count, amt);
      data.activeEnvelopeIndex = 0;
    }
    return;
  }

  // mode: same_reset
  Object.values(data.accounts).forEach((w) => {
    w.balance = w.initial;
  });
  data.transactions = [];
  data.periodLabel = label;
  if (data.envelopes?.length) {
    const count = data.envelopes.length;
    const amt = data.envelopes[0]?.initial || 100000;
    data.envelopes = createCustomEnvelopes(count, amt);
    data.activeEnvelopeIndex = 0;
    data.rolloverBalance = 0;
  }
}

// --- Ringkasan Keuangan & Analitik ---

export function computeTransactionTotals(transactions = []) {
  let totalIncome = 0;
  let totalExpense = 0;
  let totalTransfer = 0;
  let totalInvest = 0;

  transactions.forEach((tx) => {
    if (!tx) return;
    if (tx.type === 'transfer') {
      totalTransfer += Number(tx.amount) || 0;
      if (tx.transferFee) totalExpense += Number(tx.transferFee) || 0;
      return;
    }
    if (tx.type === 'asset_buy') {
      totalInvest += Number(tx.amount) || 0;
      return;
    }
    if (tx.type === 'asset_sell') {
      // Penjualan aset mengembalikan likuiditas; catat sebagai non-operating inflow
      totalInvest -= Number(tx.amount) || 0;
      return;
    }
    const delta = getTxSignedDelta(tx);
    if (delta > 0) totalIncome += Math.abs(delta);
    else if (delta < 0) totalExpense += Math.abs(delta);
  });

  return { totalIncome, totalExpense, totalTransfer, totalInvest };
}

export function computeFinancialSummary(data, ratesState) {
  const walletList = Object.values(data.accounts || {});
  const totalAccounts = walletList.reduce((s, a) => s + (a.balance || 0), 0);
  const totalInitial = walletList.reduce((s, a) => s + (a.initial || 0), 0);
  const totalEnvelopes = (data.envelopes || []).reduce((s, e) => s + (e.balance || 0), 0);
  const rolloverBalance = data.rolloverBalance || 0;
  const totalLiquid = totalAccounts + totalEnvelopes + rolloverBalance + (data.bluAccountMain || 0);

  let totalAssetsValue = 0;
  let totalAssetsCost = 0;
  let bluAssetsValue = 0;
  (data.assets || []).forEach((asset) => {
    const val = getAssetValuation(asset, ratesState);
    totalAssetsValue += val.marketValueIdr;
    totalAssetsCost += val.costBasisIdr;
    if (/blu/i.test(asset.name || '')) {
      bluAssetsValue += val.marketValueIdr;
    }
  });
  const totalAssetsPnl = totalAssetsValue - totalAssetsCost;
  const netWorth = totalLiquid + totalAssetsValue;

  const { totalIncome, totalExpense, totalTransfer, totalInvest } = computeTransactionTotals(data.transactions || []);
  const netCashflow = totalIncome - totalExpense;

  const cycleStartDay = data.settings?.cycleStartDay || 1;
  const daysToNextCycle = getDaysUntilCycle(cycleStartDay);
  const activeEnv = data.envelopes?.[data.activeEnvelopeIndex] || null;
  const spendableBase = activeEnv
    ? Math.max(0, activeEnv.balance) + totalAccounts
    : totalLiquid;
  const safeDailySpend = Math.floor(Math.max(0, totalLiquid) / daysToNextCycle);

  return {
    totalAccounts,
    totalInitial,
    totalEnvelopes,
    rolloverBalance,
    totalLiquid,
    totalAssetsValue,
    totalAssetsCost,
    totalAssetsPnl,
    bluAssetsValue,
    netWorth,
    totalIncome,
    totalExpense,
    totalTransfer,
    totalInvest,
    netCashflow,
    cycleStartDay,
    daysToNextCycle,
    safeDailySpend,
    spendableBase,
    walletCount: walletList.length,
    txCount: (data.transactions || []).length,
  };
}

// --- Kustomisasi Headline Beranda ---

export const HEADLINE_GLOBAL_METRICS = [
  { key: 'total_liquid', label: 'Total Saat Ini', optionLabel: 'Total Saat Ini (Dana Cair: Wallet + Amplop + Rollover)' },
  { key: 'net_worth', label: 'Total Kekayaan Bersih', optionLabel: 'Total Kekayaan Bersih (Dana Cair + Valas & Emas)' },
  { key: 'total_accounts', label: 'Total Saldo Wallet', optionLabel: 'Total Saldo Wallet (Semua Wallet)' },
  { key: 'envelopes_rollover', label: 'Amplop & Rollover', optionLabel: 'Amplop & Rollover' },
  { key: 'active_envelope', label: 'Amplop Aktif', optionLabel: 'Amplop Minggu Aktif' },
  { key: 'rollover', label: 'Saldo Rollover', optionLabel: 'Saldo Rollover' },
  { key: 'assets_value', label: 'Valas & Emas', optionLabel: 'Portofolio Valas & Emas' },
  { key: 'income', label: 'Masuk Periode Ini', optionLabel: 'Pemasukan Periode Ini' },
  { key: 'expense', label: 'Keluar Periode Ini', optionLabel: 'Pengeluaran Periode Ini' },
];

export function formatWalletHeadlineLabel(name) {
  const trimmed = String(name || '').trim() || 'Wallet';
  return /^saldo\b/i.test(trimmed) ? trimmed : `Saldo ${trimmed}`;
}

function findPreferredWallet(accounts, kind, excludeId = '') {
  const wallets = Object.values(accounts || {}).filter((w) => w && w.id !== excludeId);
  const matchers = kind === 'blu'
    ? [
        (w) => w.name.trim().toLowerCase() === 'blu' || w.id.toLowerCase() === 'blu',
        (w) => /blu\s*account/i.test(w.name) || /bluaccount/i.test(w.id),
        (w) => /\bblu\b/i.test(w.name) && !/valas/i.test(w.name),
        (w) => /blu/i.test(w.name) && !/valas/i.test(w.name),
        (w) => /blu/i.test(w.name) || /blu/i.test(w.id),
      ]
    : kind === 'gopay'
    ? [
        (w) => /^go-?pay$/i.test(w.name.trim()) || /^go-?pay$/i.test(w.id),
        (w) => /go-?pay/i.test(w.name) || /go-?pay/i.test(w.id),
      ]
    : [];
  for (const fn of matchers) {
    const found = wallets.find(fn);
    if (found) return found;
  }
  return null;
}

export function getHeadlineWalletGroups(data, summary = null) {
  const wallets = Object.values(data?.accounts || {}).filter(Boolean);
  const groups = [];

  const bluWallets = wallets.filter((w) => /blu/i.test(w.name || '') || /blu/i.test(w.id || ''));
  const bluMain = Number(data?.bluAccountMain) || 0;
  const bluAssetsVal = summary ? (summary.bluAssetsValue || 0) : 0;
  const hasBluAsset = (data?.assets || []).some((a) => /blu/i.test(a.name || ''));

  if (bluWallets.length >= 2 || (bluWallets.length >= 1 && (bluMain > 0 || hasBluAsset))) {
    const bluWalletTotal = bluWallets.reduce((s, w) => s + (w.balance || 0), 0) + bluMain;
    const dotColor = bluWallets[0] ? getWalletColorHex(bluWallets[0].color) : '#06b6d4';
    groups.push({
      key: 'group:blu',
      label: 'Total blu',
      optionLabel: `Total blu (${bluWallets.length} wallet)`,
      value: bluWalletTotal,
      dotColor,
      count: bluWallets.length,
    });
    if (hasBluAsset) {
      groups.push({
        key: 'group:blu_all',
        label: 'Total blu (+ Valas)',
        optionLabel: `Total blu + bluValas (${bluWallets.length} wallet + valas)`,
        value: bluWalletTotal + bluAssetsVal,
        dotColor,
        count: bluWallets.length,
      });
    }
  }

  const prefixMap = new Map();
  wallets.forEach((w) => {
    if (/blu/i.test(w.name || '') || /blu/i.test(w.id || '')) return;
    const m = String(w.name || '').trim().match(/^([A-Za-z0-9][A-Za-z0-9\s]{1,20}?)\s*[-–:|]\s*.+$/);
    if (!m) return;
    const rawPrefix = m[1].trim();
    const slug = rawPrefix.toLowerCase().replace(/\s+/g, '_');
    if (!prefixMap.has(slug)) {
      prefixMap.set(slug, { rawPrefix, wallets: [] });
    }
    prefixMap.get(slug).wallets.push(w);
  });

  prefixMap.forEach((entry, slug) => {
    if (entry.wallets.length < 2) return;
    const sum = entry.wallets.reduce((s, w) => s + (w.balance || 0), 0);
    groups.push({
      key: `group:prefix:${slug}`,
      label: `Total ${entry.rawPrefix}`,
      optionLabel: `Total ${entry.rawPrefix} (${entry.wallets.length} wallet)`,
      value: sum,
      dotColor: getWalletColorHex(entry.wallets[0].color),
      count: entry.wallets.length,
    });
  });

  return groups;
}

export function getDefaultHeadlineConfig(data) {
  const wallets = Object.values(data?.accounts || {});
  const groups = getHeadlineWalletGroups(data);
  const hasBluGroup = groups.some((g) => g.key === 'group:blu');
  const slot0 = 'total_liquid';

  let slot1;
  let gopayWallet;
  if (hasBluGroup) {
    slot1 = 'group:blu';
    gopayWallet = findPreferredWallet(data?.accounts, 'gopay')
      || wallets.find((w) => !/blu/i.test(w.name || '') && !/blu/i.test(w.id || ''))
      || null;
  } else {
    const bluWallet = findPreferredWallet(data?.accounts, 'blu') || wallets[0] || null;
    slot1 = bluWallet ? `wallet:${bluWallet.id}` : 'total_accounts';
    gopayWallet = findPreferredWallet(data?.accounts, 'gopay', bluWallet?.id || '')
      || wallets.find((w) => w.id !== bluWallet?.id)
      || null;
  }

  const slot2 = gopayWallet
    ? `wallet:${gopayWallet.id}`
    : (data?.envelopes?.length ? 'envelopes_rollover' : 'assets_value');
  return { main: 'net_worth', slots: [slot0, slot1, slot2] };
}

function isValidHeadlineKey(data, key) {
  if (!key || typeof key !== 'string') return false;
  if (HEADLINE_GLOBAL_METRICS.some((m) => m.key === key)) return true;
  if (key.startsWith('group:')) return getHeadlineWalletGroups(data).some((g) => g.key === key);
  if (key.startsWith('wallet:')) return Boolean(data?.accounts?.[key.slice(7)]);
  return false;
}

export function getEffectiveHeadlineConfig(data) {
  const defaults = getDefaultHeadlineConfig(data);
  const saved = data?.settings?.headline;
  const main = isValidHeadlineKey(data, saved?.main) ? saved.main : defaults.main;
  const slots = [0, 1, 2].map((i) => (
    isValidHeadlineKey(data, saved?.slots?.[i]) ? saved.slots[i] : defaults.slots[i]
  ));
  return { main, slots };
}

export function resolveHeadlineMetric(data, summary, key) {
  if (key?.startsWith('group:')) {
    const grp = getHeadlineWalletGroups(data, summary).find((g) => g.key === key);
    if (grp) {
      return {
        key,
        label: grp.label,
        value: grp.value,
        dotColor: grp.dotColor,
      };
    }
  }
  if (key?.startsWith('wallet:')) {
    const acc = data?.accounts?.[key.slice(7)];
    if (acc) {
      return {
        key,
        label: formatWalletHeadlineLabel(acc.name),
        value: acc.balance || 0,
        dotColor: getWalletColorHex(acc.color),
      };
    }
  }
  const activeEnv = data?.envelopes?.[data.activeEnvelopeIndex] || data?.envelopes?.[0] || null;
  switch (key) {
    case 'net_worth':
      return { key, label: 'Total Kekayaan Bersih', value: summary.netWorth, dotColor: '' };
    case 'total_liquid':
      return { key, label: 'Total Saat Ini', value: summary.totalLiquid, dotColor: '' };
    case 'total_accounts':
      return { key, label: 'Total Saldo Wallet', value: summary.totalAccounts, dotColor: '' };
    case 'envelopes_rollover':
      return { key, label: 'Amplop & Rollover', value: summary.totalEnvelopes + summary.rolloverBalance, dotColor: '' };
    case 'active_envelope':
      return { key, label: activeEnv ? `Amplop ${activeEnv.name}` : 'Amplop Aktif', value: activeEnv ? activeEnv.balance : 0, dotColor: '' };
    case 'rollover':
      return { key, label: 'Saldo Rollover', value: summary.rolloverBalance, dotColor: '' };
    case 'assets_value':
      return { key, label: 'Valas & Emas', value: summary.totalAssetsValue, dotColor: '' };
    case 'income':
      return { key, label: 'Masuk Periode Ini', value: summary.totalIncome, dotColor: '' };
    case 'expense':
      return { key, label: 'Keluar Periode Ini', value: summary.totalExpense, dotColor: '' };
    default:
      return { key: 'total_liquid', label: 'Total Saat Ini', value: summary.totalLiquid, dotColor: '' };
  }
}
