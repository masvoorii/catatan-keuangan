// Zero-dependency responsive SVG charts (mendukung Light & Dark mode via CSS variables)
import { escapeHtml, formatRupiah, formatCompactRupiah } from './utils.js';

export function renderCategoryDonut(container, items, total) {
  if (!container) return;
  if (!items || !items.length || total <= 0) {
    container.innerHTML = `<p class="empty-state">Belum ada data pengeluaran untuk ditampilkan.</p>`;
    return;
  }

  const size = 190;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 70;
  const strokeWidth = 26;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;
  const slices = items.map((item) => {
    const pct = item.amount / total;
    const dash = Math.max(0.5, pct * circumference);
    const seg = `<circle
      cx="${cx}" cy="${cy}" r="${radius}"
      fill="none"
      stroke="${escapeHtml(item.color)}"
      stroke-width="${strokeWidth}"
      stroke-dasharray="${dash.toFixed(2)} ${circumference.toFixed(2)}"
      stroke-dashoffset="${(-offset).toFixed(2)}"
      class="donut-seg"
      data-filter-category="${escapeHtml(item.id)}"
    ><title>${escapeHtml(item.label)}: ${formatRupiah(item.amount)} (${(pct * 100).toFixed(1)}%)</title></circle>`;
    offset += dash;
    return seg;
  }).join('');

  const legend = items.map((item) => {
    const pct = ((item.amount / total) * 100).toFixed(1);
    return `
      <button type="button" class="donut-legend-item" data-filter-category="${escapeHtml(item.id)}">
        <span class="donut-dot" style="background:${escapeHtml(item.color)}"></span>
        <span class="donut-legend-label">${escapeHtml(item.icon)} ${escapeHtml(item.label)}</span>
        <span class="donut-legend-pct">${pct}%</span>
        <span class="donut-legend-val">${formatRupiah(item.amount)}</span>
      </button>
    `;
  }).join('');

  container.innerHTML = `
    <div class="donut-layout">
      <div class="donut-svg-wrap">
        <svg viewBox="0 0 ${size} ${size}" class="donut-svg" role="img" aria-label="Grafik pengeluaran per kategori">
          <circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="var(--border)" stroke-width="${strokeWidth}" opacity="0.4"></circle>
          <g transform="rotate(-90 ${cx} ${cy})">${slices}</g>
        </svg>
        <div class="donut-center">
          <span class="donut-center-label">Total Keluar</span>
          <strong class="donut-center-val">${formatCompactRupiah(total)}</strong>
        </div>
      </div>
      <div class="donut-legend">${legend}</div>
    </div>
  `;
}

export function renderDailyBarChart(container, dailySeries) {
  if (!container) return;
  if (!dailySeries || !dailySeries.length) {
    container.innerHTML = `<p class="empty-state">Belum ada data harian untuk ditampilkan.</p>`;
    return;
  }

  const maxVal = Math.max(1000, ...dailySeries.map((d) => d.expense));
  const width = 560;
  const height = 200;
  const padLeft = 46;
  const padRight = 10;
  const padTop = 18;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const gap = 4;
  const barW = Math.max(6, (chartW / dailySeries.length) - gap);

  const gridLines = [0, 0.5, 1].map((ratio) => {
    const y = padTop + chartH - ratio * chartH;
    const label = ratio === 0 ? '0' : formatCompactRupiah(maxVal * ratio);
    return `
      <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="var(--border)" stroke-dasharray="${ratio === 0 ? '' : '3 3'}" />
      <text x="${padLeft - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="var(--text-muted)">${label}</text>
    `;
  }).join('');

  const bars = dailySeries.map((d, idx) => {
    const x = padLeft + idx * (barW + gap) + gap / 2;
    const h = Math.max(d.expense > 0 ? 3 : 0, (d.expense / maxVal) * chartH);
    const y = padTop + chartH - h;
    const showLabel = dailySeries.length <= 10 || idx % 2 === 0 || idx === dailySeries.length - 1;
    return `
      <g class="bar-group">
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="var(--accent)" opacity="${d.expense > 0 ? '0.92' : '0.2'}">
          <title>${escapeHtml(d.fullLabel)}: ${formatRupiah(d.expense)}</title>
        </rect>
        ${showLabel ? `<text x="${(x + barW / 2).toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="9.5" fill="var(--text-muted)">${escapeHtml(d.shortLabel)}</text>` : ''}
      </g>
    `;
  }).join('');

  container.innerHTML = `
    <div class="chart-scroll">
      <svg viewBox="0 0 ${width} ${height}" class="bar-svg" role="img" aria-label="Grafik pengeluaran harian">
        ${gridLines}
        ${bars}
      </svg>
    </div>
  `;
}

export function renderPeriodComparisonChart(container, periods) {
  if (!container) return;
  if (!periods || !periods.length) {
    container.innerHTML = `<p class="empty-state">Arsip bulan sebelumnya akan otomatis dibandingkan di sini.</p>`;
    return;
  }

  const maxVal = Math.max(1000, ...periods.flatMap((p) => [p.income, p.expense]));
  const rows = periods.map((p) => {
    const inPct = Math.min(100, Math.round((p.income / maxVal) * 100));
    const outPct = Math.min(100, Math.round((p.expense / maxVal) * 100));
    const diff = p.income - p.expense;
    return `
      <div class="period-cmp-row">
        <div class="period-cmp-head">
          <strong>${escapeHtml(p.label)}</strong>
          <span class="period-cmp-diff ${diff >= 0 ? 'text-emerald' : 'text-rose'}">${diff >= 0 ? '+' : '-'}${formatRupiah(Math.abs(diff))}</span>
        </div>
        <div class="period-cmp-bar-wrap">
          <span class="period-cmp-tag">Masuk</span>
          <div class="period-cmp-track"><div class="period-cmp-fill is-income" style="width:${inPct}%"></div></div>
          <span class="period-cmp-val">${formatCompactRupiah(p.income)}</span>
        </div>
        <div class="period-cmp-bar-wrap">
          <span class="period-cmp-tag">Keluar</span>
          <div class="period-cmp-track"><div class="period-cmp-fill is-expense" style="width:${outPct}%"></div></div>
          <span class="period-cmp-val">${formatCompactRupiah(p.expense)}</span>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = `<div class="period-cmp-list">${rows}</div>`;
}
