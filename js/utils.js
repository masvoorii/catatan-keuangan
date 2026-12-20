// Utilitas format, tanggal, validasi input, kursor auto-titik, dan export JSON/Excel/CSV
import { MONTHS_ID, MONTHS_FULL_ID, getAssetSpec, inferCategory, getCategoryMeta } from './config.js';

export function getToday() {
  return new Date().toLocaleDateString('en-CA');
}

export function getYesterday() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toLocaleDateString('en-CA');
}

export function generateId(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

export function getSuggestedPeriodLabel(currentLabel) {
  if (currentLabel) {
    const match = String(currentLabel).trim().match(/^([A-Za-z]+)\s+(\d{4})$/);
    if (match) {
      const mIdx = MONTHS_ID.findIndex((m) => m.toLowerCase() === match[1].toLowerCase());
      const mFullIdx = MONTHS_FULL_ID.findIndex((m) => m.toLowerCase() === match[1].toLowerCase());
      const idx = mIdx !== -1 ? mIdx : mFullIdx;
      const year = parseInt(match[2], 10);
      if (idx !== -1 && !Number.isNaN(year)) {
        const nextIdx = (idx + 1) % 12;
        const nextYear = idx === 11 ? year + 1 : year;
        return `${MONTHS_ID[nextIdx]} ${nextYear}`;
      }
    }
  }
  const now = new Date();
  return `${MONTHS_ID[now.getMonth()]} ${now.getFullYear()}`;
}

export function formatDateIndo(dateStr) {
  if (!dateStr) return '-';
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return String(dateStr);
  const [y, m, d] = parts;
  return `${parseInt(d, 10)} ${MONTHS_ID[parseInt(m, 10) - 1] || m} ${y}`;
}

export function formatRelativeDateHeader(dateStr) {
  if (!dateStr) return 'Tanpa Tanggal';
  if (dateStr === getToday()) return `Hari Ini • ${formatDateIndo(dateStr)}`;
  if (dateStr === getYesterday()) return `Kemarin • ${formatDateIndo(dateStr)}`;
  return formatDateIndo(dateStr);
}

// Hitung mundur menuju tanggal mulai siklus/gajian berikutnya (1–28)
export function getDaysUntilCycle(cycleStartDay = 1, nowDate = new Date()) {
  const safeDay = Math.max(1, Math.min(28, Math.round(Number(cycleStartDay) || 1)));
  const today = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  let target = new Date(today.getFullYear(), today.getMonth(), safeDay);
  if (target <= today) {
    target = new Date(today.getFullYear(), today.getMonth() + 1, safeDay);
  }
  const diffMs = target.getTime() - today.getTime();
  return Math.max(1, Math.ceil(diffMs / 86400000));
}

export function parseRupiahInput(val, { allowNegative = false } = {}) {
  const raw = String(val ?? '').trim();
  if (!raw) return NaN;
  const isNeg = allowNegative && raw.startsWith('-');
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return NaN;
  const parsed = parseInt(digits, 10);
  if (Number.isNaN(parsed)) return NaN;
  return isNeg && parsed > 0 ? -parsed : parsed;
}

export function parseDecimalInput(val) {
  const raw = String(val ?? '').trim().replace(/\s+/g, '');
  if (!raw) return NaN;
  // Izinkan koma maupun titik sebagai desimal (format Indonesia: 5,25 -> 5.25)
  const normalized = raw.includes(',') && raw.includes('.')
    ? raw.replace(/\./g, '').replace(',', '.')
    : raw.replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : NaN;
}

export function formatDotNumber(num) {
  const n = Math.round(Number(num) || 0);
  return (n < 0 ? '-' : '') + Math.abs(n).toLocaleString('id-ID');
}

export function formatRupiah(num) {
  const n = Math.round(Number(num) || 0);
  return (n < 0 ? '-Rp' : 'Rp') + Math.abs(n).toLocaleString('id-ID');
}

export function formatSignedRupiah(num) {
  const n = Math.round(Number(num) || 0);
  if (n === 0) return 'Rp0';
  return (n > 0 ? '+Rp' : '-Rp') + Math.abs(n).toLocaleString('id-ID');
}

export function formatCompactRupiah(num) {
  const n = Number(num) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}jt`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}rb`;
  return `${sign}${Math.round(abs)}`;
}

export function formatAssetQty(qty, code) {
  const spec = getAssetSpec(code);
  const n = Number(qty) || 0;
  const formatted = n.toLocaleString('id-ID', {
    minimumFractionDigits: spec.kind === 'gold' ? (n % 1 === 0 ? 0 : 2) : (spec.decimals > 0 ? 2 : 0),
    maximumFractionDigits: spec.decimals,
  });
  return spec.kind === 'gold' ? `${formatted} gram` : `${spec.symbol}${formatted}`;
}

export function formatTimeAgo(timestamp) {
  if (!timestamp) return 'Belum diperbarui';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Baru saja';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} mnt lalu`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} jam lalu`;
  return `${Math.floor(diffSec / 86400)} hari lalu`;
}

// Auto-format ribuan dengan menjaga posisi kursor (cursor-safe)
export function attachAutoDotFormat(inputOrId, { allowNegative = false } = {}) {
  const el = typeof inputOrId === 'string' ? document.getElementById(inputOrId) : inputOrId;
  if (!el || el.dataset.autoDotBound === '1') return;
  el.dataset.autoDotBound = '1';

  el.addEventListener('input', () => {
    const raw = el.value;
    const caret = el.selectionStart ?? raw.length;
    const isNeg = allowNegative && raw.trim().startsWith('-');

    // Hitung jumlah digit sebelum kursor
    const beforeCaret = raw.slice(0, caret);
    const digitsBefore = beforeCaret.replace(/[^0-9]/g, '').length;

    const digits = raw.replace(/[^0-9]/g, '');
    if (!digits) {
      el.value = isNeg ? '-' : '';
      return;
    }

    // Hilangkan nol di depan kecuali cuma angka "0"
    const cleanDigits = digits.replace(/^0+(?=\d)/, '');
    const formatted = (isNeg ? '-' : '') + Number(cleanDigits).toLocaleString('id-ID');
    el.value = formatted;

    // Pulihkan kursor tepat setelah digitsBefore digit
    const adjustedDigitsBefore = Math.min(digitsBefore, cleanDigits.length);
    let newCaret = isNeg ? 1 : 0;
    let seen = 0;
    while (newCaret < formatted.length && seen < adjustedDigitsBefore) {
      if (/[0-9]/.test(formatted[newCaret])) seen += 1;
      newCaret += 1;
    }
    try {
      el.setSelectionRange(newCaret, newCaret);
    } catch {}
  });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportProfileJson(profile) {
  const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
  const safeName = String(profile?.name || 'user').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  downloadBlob(blob, `catatan-keuangan-${safeName}-${getToday()}.json`);
}

function csvCell(val) {
  const str = String(val ?? '');
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsvContent(rows) {
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

function txToExportRow(tx, periodLabel) {
  const catId = inferCategory(tx);
  const typeLabel = tx.type === 'income'
    ? 'Penghasilan'
    : tx.type === 'transfer'
    ? 'Transfer'
    : tx.type === 'asset_buy'
    ? 'Beli Aset'
    : tx.type === 'asset_sell'
    ? 'Jual Aset'
    : 'Pengeluaran';
  const catLabel = getCategoryMeta(catId, tx.type).label;
  return {
    Periode: periodLabel,
    Tanggal: tx.date || '',
    Tipe: typeLabel,
    Kategori: catLabel,
    Catatan: tx.note || '',
    'Wallet Asal': tx.accountLabel || tx.accountKey || '',
    'Wallet Tujuan': tx.toAccountLabel || tx.toAccountKey || '',
    Nominal: Number(tx.amount) || 0,
    Biaya: Number(tx.transferFee) || 0,
  };
}

let xlsxLoadPromise = null;
function loadSheetJS() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (xlsxLoadPromise) return xlsxLoadPromise;
  xlsxLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
    script.async = true;
    script.onload = () => (window.XLSX ? resolve(window.XLSX) : reject(new Error('SheetJS kosong')));
    script.onerror = () => reject(new Error('Gagal memuat SheetJS'));
    document.head.appendChild(script);
  });
  return xlsxLoadPromise;
}

export async function exportProfileExcel(profile, summary, getAssetValuation) {
  const data = profile.data;
  const safeName = String(profile?.name || 'user').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const activeRows = (data.transactions || []).map((tx) => txToExportRow(tx, data.periodLabel || 'Aktif'));
  const archiveRows = [];
  (data.archives || []).forEach((arc) => {
    (arc.transactions || []).forEach((tx) => {
      archiveRows.push(txToExportRow(tx, arc.label || 'Arsip'));
    });
  });

  const walletRows = Object.values(data.accounts || {}).map((w) => ({
    Tipe: 'Wallet',
    Nama: w.name,
    'Saldo Awal': w.initial || 0,
    'Saldo Saat Ini': w.balance || 0,
    Status: 'Aktif',
  }));
  (data.envelopes || []).forEach((env) => {
    walletRows.push({
      Tipe: 'Amplop',
      Nama: env.name,
      'Saldo Awal': env.initial || 0,
      'Saldo Saat Ini': env.balance || 0,
      Status: env.status || '',
    });
  });
  if ((data.envelopes || []).length || (data.rolloverBalance || 0) > 0) {
    walletRows.push({
      Tipe: 'Rollover',
      Nama: 'Saldo Rollover',
      'Saldo Awal': 0,
      'Saldo Saat Ini': data.rolloverBalance || 0,
      Status: 'Tersedia',
    });
  }

  const assetRows = (data.assets || []).map((asset) => {
    const val = getAssetValuation ? getAssetValuation(asset) : { rate: 0, source: '-', marketValueIdr: 0, pnlIdr: 0 };
    return {
      Nama: asset.name,
      Kode: asset.code,
      Jumlah: asset.quantity,
      'Modal Beli (IDR)': asset.costBasisIdr || 0,
      'Kurs Efektif (IDR)': Math.round(val.rate || 0),
      'Sumber Kurs': val.source,
      'Nilai Sekarang (IDR)': Math.round(val.marketValueIdr || 0),
      'Untung / Rugi (IDR)': Math.round(val.pnlIdr || 0),
    };
  });

  const summaryRows = [
    { Metrik: 'Nama Akun', Nilai: profile.name },
    { Metrik: 'Periode Aktif', Nilai: data.periodLabel || '-' },
    { Metrik: 'Tanggal Export', Nilai: getToday() },
    { Metrik: 'Total Wallet', Nilai: summary?.totalAccounts || 0 },
    { Metrik: 'Total Amplop + Rollover', Nilai: (summary?.totalEnvelopes || 0) + (summary?.rolloverBalance || 0) },
    { Metrik: 'Nilai Aset Valas & Emas', Nilai: Math.round(summary?.totalAssetsValue || 0) },
    { Metrik: 'Total Kekayaan Bersih', Nilai: Math.round(summary?.netWorth || 0) },
    { Metrik: 'Pemasukan Periode Aktif', Nilai: summary?.totalIncome || 0 },
    { Metrik: 'Pengeluaran Periode Aktif', Nilai: summary?.totalExpense || 0 },
  ];

  try {
    const XLSX = await loadSheetJS();
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Ringkasan');
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(activeRows.length ? activeRows : [{ Info: 'Belum ada transaksi' }]),
      'Transaksi Aktif'
    );
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(walletRows), 'Wallet & Amplop');
    if (assetRows.length) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(assetRows), 'Aset Valas & Emas');
    }
    if (archiveRows.length) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(archiveRows), 'Arsip');
    }
    XLSX.writeFile(wb, `catatan-keuangan-${safeName}-${getToday()}.xlsx`);
    return { format: 'xlsx' };
  } catch {
    // Fallback otomatis ke CSV UTF-8 BOM jika offline / CDN SheetJS gagal
    const headers = ['Periode', 'Tanggal', 'Tipe', 'Kategori', 'Catatan', 'Wallet Asal', 'Wallet Tujuan', 'Nominal', 'Biaya'];
    const allRows = [...activeRows, ...archiveRows];
    const csvRows = [headers, ...allRows.map((r) => headers.map((h) => r[h]))];
    const blob = new Blob([buildCsvContent(csvRows)], { type: 'text/csv;charset=utf-8;' });
    downloadBlob(blob, `catatan-keuangan-${safeName}-${getToday()}.csv`);
    return { format: 'csv' };
  }
}
