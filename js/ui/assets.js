// UI Portofolio Aset: Valas (bluValas USD, SGD, EUR, dll.) & Emas (Gram) + Kurs Live & Custom blu
import { getAssetSpec, SUPPORTED_ASSETS } from '../config.js';
import {
  escapeHtml,
  formatRupiah,
  formatSignedRupiah,
  formatAssetQty,
  formatTimeAgo,
} from '../utils.js';
import { getAssetValuation } from '../rates.js';
import { state, getCurrentData } from '../state.js';

export function renderAssetsView() {
  const data = getCurrentData();
  const listEl = document.getElementById('assets-list');
  const ratesInfoEl = document.getElementById('assets-rates-info');
  const tickerEl = document.getElementById('assets-ticker');
  const totalValEl = document.getElementById('assets-total-value');
  const totalCostEl = document.getElementById('assets-total-cost');
  const totalPnlEl = document.getElementById('assets-total-pnl');
  if (!data || !listEl) return;

  const rates = state.rates;
  if (ratesInfoEl) {
    const timeLabel = rates.fetchedAt ? formatTimeAgo(rates.fetchedAt) : 'Estimasi default';
    ratesInfoEl.textContent = `${rates.source} • ${timeLabel}`;
  }

  if (tickerEl) {
    const highlights = ['USD', 'SGD', 'XAU'].map((code) => {
      const spec = getAssetSpec(code);
      const val = Number(rates.ratesIdr?.[code]) || spec.defaultRateIdr;
      const suffix = code === 'XAU' ? '/g' : '';
      return `<div class="ticker-chip"><span>${spec.flag} ${spec.code}</span><strong class="num">${formatRupiah(val)}${suffix}</strong></div>`;
    }).join('');
    tickerEl.innerHTML = highlights;
  }

  const assets = data.assets || [];
  let sumValue = 0;
  let sumCost = 0;
  const cards = assets.map((asset) => {
    const spec = getAssetSpec(asset.code);
    const val = getAssetValuation(asset, rates);
    sumValue += val.marketValueIdr;
    sumCost += val.costBasisIdr;

    const pnlClass = val.pnlIdr > 0 ? 'text-emerald' : val.pnlIdr < 0 ? 'text-rose' : '';
    const pnlPctStr = val.costBasisIdr > 0 ? ` (${val.pnlIdr >= 0 ? '+' : ''}${val.pnlPct.toFixed(1)}%)` : '';
    const rateSuffix = spec.kind === 'gold' ? '/gram' : `/${spec.code}`;

    return `
      <div class="asset-card">
        <div class="asset-head">
          <div class="asset-title-wrap">
            <span class="asset-flag">${spec.flag}</span>
            <div>
              <div class="asset-name">${escapeHtml(asset.name)}</div>
              <div class="asset-qty num">${formatAssetQty(val.qty, asset.code)}</div>
            </div>
          </div>
          <span class="badge ${val.isCustom ? 'badge-blue' : 'badge-muted'}">${escapeHtml(val.source)}</span>
        </div>

        <div class="asset-stats">
          <div>
            <span class="asset-stat-label">Nilai Sekarang</span>
            <strong class="num">${formatRupiah(val.marketValueIdr)}</strong>
          </div>
          <div>
            <span class="asset-stat-label">Modal Beli</span>
            <span class="num">${formatRupiah(val.costBasisIdr)}</span>
          </div>
          <div>
            <span class="asset-stat-label">Untung / Rugi</span>
            <span class="num ${pnlClass}">${formatSignedRupiah(val.pnlIdr)}${pnlPctStr}</span>
          </div>
        </div>

        <div class="asset-rate-line num">
          Kurs aktif: <strong>${formatRupiah(val.rate)}</strong>${rateSuffix}
          ${val.avgBuyRate > 0 ? ` • Avg beli: ${formatRupiah(val.avgBuyRate)}${rateSuffix}` : ''}
          ${val.isCustom ? ` • Pasar: ${formatRupiah(val.marketRate)}${rateSuffix}` : ''}
        </div>

        <div class="asset-actions">
          <button type="button" class="btn btn-sm btn-primary" data-action="buy-more-asset" data-asset-id="${escapeHtml(asset.id)}">+ Beli</button>
          <button type="button" class="btn btn-sm btn-secondary" data-action="sell-asset" data-asset-id="${escapeHtml(asset.id)}" ${val.qty <= 0 ? 'disabled' : ''}>Jual</button>
          <button type="button" class="btn btn-sm btn-ghost" data-action="edit-asset" data-asset-id="${escapeHtml(asset.id)}">Atur Kurs</button>
          <button type="button" class="icon-btn-xs danger" data-action="delete-asset" data-asset-id="${escapeHtml(asset.id)}" title="Hapus Aset">✕</button>
        </div>
      </div>
    `;
  });

  if (totalValEl) totalValEl.textContent = formatRupiah(sumValue);
  if (totalCostEl) totalCostEl.textContent = formatRupiah(sumCost);
  if (totalPnlEl) {
    const pnl = sumValue - sumCost;
    const pct = sumCost > 0 ? ` (${pnl >= 0 ? '+' : ''}${((pnl / sumCost) * 100).toFixed(1)}%)` : '';
    totalPnlEl.textContent = `${formatSignedRupiah(pnl)}${pct}`;
    totalPnlEl.className = `kpi-value num ${pnl > 0 ? 'text-emerald' : pnl < 0 ? 'text-rose' : ''}`;
  }

  if (!cards.length) {
    listEl.innerHTML = `
      <div class="empty-card">
        <div class="empty-emoji">🪙</div>
        <h3>Belum Ada Valas atau Emas</h3>
        <p>Catat tabungan seperti <strong>bluValas USD</strong> (US$5) atau emas (gram) untuk melihat estimasi nilai sekarang &amp; untung/ruginya.</p>
        <div class="empty-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="open-new-asset" data-mode="record">Catat Aset Sudah Dimiliki</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="open-new-asset" data-mode="buy">Beli dari Wallet</button>
        </div>
      </div>
    `;
    return;
  }

  listEl.innerHTML = cards.join('');
}

export function getSupportedAssetOptionsHtml(selectedCode = 'USD') {
  return SUPPORTED_ASSETS.map(
    (s) => `<option value="${s.code}" ${s.code === selectedCode ? 'selected' : ''}>${s.flag} ${escapeHtml(s.name)}</option>`
  ).join('');
}
