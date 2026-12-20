// UI Riwayat Transaksi: grouping per tanggal, subtotal harian, badge kategori/tipe, & filter tahan sync
import { getCategoryMeta, inferCategory } from '../config.js';
import {
  escapeHtml,
  formatRupiah,
  formatRelativeDateHeader,
} from '../utils.js';
import {
  state,
  getCurrentData,
  getAccountLabel,
  getTxSignedDelta,
  computeTransactionTotals,
} from '../state.js';
import { populateAccountSelect, populateCategorySelect } from './dashboard.js';

export function populateTransactionFilters() {
  const data = getCurrentData();
  if (!data) return;

  const periodSel = document.getElementById('filter-period');
  if (periodSel) {
    const prev = state.filters.period || periodSel.value || 'active';
    const opts = [`<option value="active">${escapeHtml(data.periodLabel)} (Aktif)</option>`];
    (data.archives || []).forEach((arc) => {
      opts.push(`<option value="${escapeHtml(arc.id)}">${escapeHtml(arc.label)} (${arc.transactions.length})</option>`);
    });
    periodSel.innerHTML = opts.join('');
    const nextVal = [...periodSel.options].some((o) => o.value === prev) ? prev : 'active';
    periodSel.value = nextVal;
    state.filters.period = nextVal;
  }

  const typeSel = document.getElementById('filter-type');
  if (typeSel && state.filters.type) typeSel.value = state.filters.type;

  const accSel = document.getElementById('filter-account');
  if (accSel) {
    populateAccountSelect(accSel, { includeAllOption: true, includeEnvelopes: true, includeRollover: true, preserveValue: false });
    if ([...accSel.options].some((o) => o.value === state.filters.account)) {
      accSel.value = state.filters.account;
    } else {
      accSel.value = 'all';
      state.filters.account = 'all';
    }
  }

  const catSel = document.getElementById('filter-category');
  if (catSel) {
    populateCategorySelect(catSel, 'all', { includeAll: true, preserveValue: false });
    if ([...catSel.options].some((o) => o.value === state.filters.category)) {
      catSel.value = state.filters.category;
    } else {
      catSel.value = 'all';
      state.filters.category = 'all';
    }
  }

  const searchInput = document.getElementById('search-note');
  if (searchInput && document.activeElement !== searchInput) {
    searchInput.value = state.filters.search || '';
  }
}

export function renderTransactions() {
  const data = getCurrentData();
  const container = document.getElementById('transactions-container');
  const banner = document.getElementById('archive-banner');
  const summaryBar = document.getElementById('tx-filter-summary');
  if (!data || !container) return;

  const periodId = state.filters.period || 'active';
  const filterType = state.filters.type || 'all';
  const filterAcc = state.filters.account || 'all';
  const filterCat = state.filters.category || 'all';
  const query = (state.filters.search || '').trim().toLowerCase();

  const isArchive = periodId !== 'active';
  const archiveObj = isArchive ? (data.archives || []).find((a) => a.id === periodId) : null;
  const sourceList = archiveObj ? archiveObj.transactions : (data.transactions || []);

  if (banner) {
    if (archiveObj) {
      const totals = computeTransactionTotals(sourceList);
      document.getElementById('archive-summary').textContent =
        `Arsip ${archiveObj.label} (Baca Saja) • Masuk: ${formatRupiah(totals.totalIncome)} • Keluar: ${formatRupiah(totals.totalExpense)}`;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }

  const filtered = sourceList
    .filter((tx) => {
      if (!tx) return false;
      const catId = inferCategory(tx);
      const isIncome = tx.type === 'income' || (tx.isBalanceSync && (tx.signedDelta ?? 0) > 0);
      const isAsset = tx.type === 'asset_buy' || tx.type === 'asset_sell';
      const isTransfer = tx.type === 'transfer';

      let matchType = true;
      if (filterType === 'expense') matchType = !isIncome && !isTransfer && !isAsset;
      else if (filterType === 'income') matchType = isIncome;
      else if (filterType === 'transfer') matchType = isTransfer;
      else if (filterType === 'asset') matchType = isAsset;

      const matchAcc = filterAcc === 'all' || tx.accountKey === filterAcc || tx.toAccountKey === filterAcc;
      const matchCat = filterCat === 'all' || catId === filterCat;
      const matchQuery = !query || String(tx.note || '').toLowerCase().includes(query)
        || String(tx.accountLabel || '').toLowerCase().includes(query);

      return matchType && matchAcc && matchCat && matchQuery;
    })
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  if (summaryBar) {
    const totals = computeTransactionTotals(filtered);
    summaryBar.innerHTML = `
      <span>${filtered.length} transaksi</span>
      <span>•</span>
      <span class="text-emerald num">+${formatRupiah(totals.totalIncome)}</span>
      <span>•</span>
      <span class="text-rose num">-${formatRupiah(totals.totalExpense)}</span>
    `;
  }

  if (!filtered.length) {
    container.innerHTML = `<p class="empty-state">Tidak ada catatan transaksi yang cocok.</p>`;
    return;
  }

  // Kelompokkan berdasarkan tanggal
  const groups = new Map();
  filtered.forEach((tx) => {
    const dKey = tx.date || '0000-00-00';
    if (!groups.has(dKey)) groups.set(dKey, []);
    groups.get(dKey).push(tx);
  });

  const html = [];
  for (const [dateKey, items] of groups.entries()) {
    const dayTotals = computeTransactionTotals(items);
    const subParts = [];
    if (dayTotals.totalIncome > 0) subParts.push(`<span class="text-emerald">+${formatRupiah(dayTotals.totalIncome)}</span>`);
    if (dayTotals.totalExpense > 0) subParts.push(`<span class="text-rose">-${formatRupiah(dayTotals.totalExpense)}</span>`);

    const rows = items.map((tx) => {
      const catId = inferCategory(tx);
      const cat = getCategoryMeta(catId, tx.type);
      const fromLabel = getAccountLabel(data, tx.accountKey, tx.envelopeIndex, tx.accountLabel);
      const toLabel = tx.toAccountKey ? getAccountLabel(data, tx.toAccountKey, tx.toEnvelopeIndex, tx.toAccountLabel) : '';

      let amtClass = 'text-rose';
      let amtPrefix = '-';
      let routeLabel = fromLabel;
      let extraBadges = '';

      if (tx.type === 'transfer') {
        amtClass = 'text-blue';
        amtPrefix = '⇄ ';
        routeLabel = `${fromLabel} → ${toLabel}`;
        if (tx.transferFee) extraBadges += `<span class="badge badge-muted">Biaya ${formatRupiah(tx.transferFee)}</span>`;
      } else if (tx.type === 'asset_buy') {
        amtClass = 'text-amber';
        amtPrefix = '';
        extraBadges += `<span class="badge badge-amber">Beli ${escapeHtml(tx.assetCode || 'Aset')}</span>`;
      } else if (tx.type === 'asset_sell') {
        amtClass = 'text-emerald';
        amtPrefix = '+';
        extraBadges += `<span class="badge badge-emerald">Jual ${escapeHtml(tx.assetCode || 'Aset')}</span>`;
      } else {
        const delta = getTxSignedDelta(tx);
        if (delta > 0) {
          amtClass = 'text-emerald';
          amtPrefix = '+';
        }
      }

      if (tx.splitGroupId) {
        extraBadges += `<span class="badge badge-muted">Split</span>`;
      }
      if (tx.isBalanceSync) {
        extraBadges += `<span class="badge badge-muted">Rekonsiliasi</span>`;
      }

      const actions = isArchive
        ? ''
        : `<div class="tx-actions">
             <button type="button" class="icon-btn-xs" data-action="edit-tx" data-tx-id="${escapeHtml(tx.id)}">Edit</button>
             <button type="button" class="icon-btn-xs danger" data-action="delete-tx" data-tx-id="${escapeHtml(tx.id)}">Hapus</button>
           </div>`;

      return `
        <article class="tx-item">
          <div class="tx-icon" style="background:${escapeHtml(cat.color)}1f; color:${escapeHtml(cat.color)}" title="${escapeHtml(cat.label)}">${escapeHtml(cat.icon)}</div>
          <div class="tx-body">
            <div class="tx-title-row">
              <span class="tx-note">${escapeHtml(tx.note)}</span>
              <span class="tx-amount num ${amtClass}">${amtPrefix}${formatRupiah(tx.amount)}</span>
            </div>
            <div class="tx-meta-row">
              <span class="tx-meta">${escapeHtml(cat.label)} • ${escapeHtml(routeLabel)}</span>
              <div class="tx-badges">${extraBadges}</div>
              ${actions}
            </div>
          </div>
        </article>
      `;
    }).join('');

    html.push(`
      <section class="tx-day-group">
        <div class="tx-day-header">
          <strong>${escapeHtml(formatRelativeDateHeader(dateKey))}</strong>
          <div class="tx-day-sub num">${subParts.join(' ')}</div>
        </div>
        <div class="tx-day-list">${rows}</div>
      </section>
    `);
  }

  container.innerHTML = html.join('');
}
