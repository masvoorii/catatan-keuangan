// UI Tab Statistik: arus kas, donut kategori, bar harian, top 5 pengeluaran, & perbandingan arsip
import { getCategoryMeta, inferCategory } from '../config.js';
import { escapeHtml, formatRupiah, formatSignedRupiah, formatDateIndo } from '../utils.js';
import { state, getCurrentData, getTxSignedDelta, computeTransactionTotals } from '../state.js';
import { renderCategoryDonut, renderDailyBarChart, renderPeriodComparisonChart } from '../charts.js';

export function renderAnalytics() {
  const data = getCurrentData();
  if (!data) return;

  const periodSel = document.getElementById('analytics-period');
  if (periodSel) {
    const prev = periodSel.value || 'active';
    const opts = [`<option value="active">${escapeHtml(data.periodLabel)} (Aktif)</option>`];
    (data.archives || []).forEach((arc) => {
      opts.push(`<option value="${escapeHtml(arc.id)}">${escapeHtml(arc.label)} (${arc.transactions.length})</option>`);
    });
    periodSel.innerHTML = opts.join('');
    if ([...periodSel.options].some((o) => o.value === prev)) periodSel.value = prev;
  }

  const chosenPeriod = periodSel?.value || 'active';
  const archiveObj = chosenPeriod !== 'active'
    ? (data.archives || []).find((a) => a.id === chosenPeriod)
    : null;
  const txList = archiveObj ? archiveObj.transactions : (data.transactions || []);

  const totals = computeTransactionTotals(txList);
  const net = totals.totalIncome - totals.totalExpense;
  const savingRate = totals.totalIncome > 0
    ? `${Math.round((net / totals.totalIncome) * 100)}%`
    : '-';

  const setTxt = (id, text, cls) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = text;
    if (cls) el.className = cls;
  };
  setTxt('ana-income', formatRupiah(totals.totalIncome));
  setTxt('ana-expense', formatRupiah(totals.totalExpense));
  setTxt('ana-net', formatSignedRupiah(net), `kpi-value num ${net >= 0 ? 'text-emerald' : 'text-rose'}`);
  setTxt('ana-rate', `Rasio simpan: ${savingRate}`);

  // Agregasi pengeluaran per kategori (exclude transfer & asset_buy; include transferFee di transfer)
  const catMap = new Map();
  let catTotal = 0;
  const dailyMap = new Map();
  const expenseItems = [];

  txList.forEach((tx) => {
    if (!tx) return;
    if (tx.type === 'transfer') {
      if (tx.transferFee > 0) {
        const fee = Number(tx.transferFee) || 0;
        const day = tx.date || '';
        if (day) dailyMap.set(day, (dailyMap.get(day) || 0) + fee);
        catMap.set('tagihan', (catMap.get('tagihan') || 0) + fee);
        catTotal += fee;
      }
      return;
    }
    if (tx.type === 'asset_buy' || tx.type === 'asset_sell') return;
    const delta = getTxSignedDelta(tx);
    if (delta >= 0) return;

    const amt = Math.abs(delta);
    const catId = inferCategory(tx);
    catMap.set(catId, (catMap.get(catId) || 0) + amt);
    catTotal += amt;

    const day = tx.date || '';
    if (day) dailyMap.set(day, (dailyMap.get(day) || 0) + amt);
    expenseItems.push({ ...tx, absAmount: amt, catId });
  });

  const catSeries = Array.from(catMap.entries())
    .map(([id, amount]) => {
      const meta = getCategoryMeta(id, 'expense');
      return { id, label: meta.label, icon: meta.icon, color: meta.color, amount };
    })
    .sort((a, b) => b.amount - a.amount);

  renderCategoryDonut(document.getElementById('chart-category-donut'), catSeries, catTotal);

  // 14 hari aktif terakhir yang ada transaksi
  const sortedDays = Array.from(dailyMap.keys()).sort();
  const recentDays = sortedDays.slice(-14);
  const dailySeries = recentDays.map((d) => {
    const [, m, day] = d.split('-');
    return {
      date: d,
      shortLabel: `${parseInt(day, 10)}/${parseInt(m, 10)}`,
      fullLabel: formatDateIndo(d),
      expense: dailyMap.get(d) || 0,
    };
  });
  renderDailyBarChart(document.getElementById('chart-daily-bar'), dailySeries);

  // Top 5 pengeluaran terbesar
  const topEl = document.getElementById('top-expenses-list');
  if (topEl) {
    const top5 = expenseItems.sort((a, b) => b.absAmount - a.absAmount).slice(0, 5);
    if (!top5.length) {
      topEl.innerHTML = `<p class="empty-state">Belum ada pengeluaran tercatat.</p>`;
    } else {
      topEl.innerHTML = top5.map((tx, i) => {
        const meta = getCategoryMeta(tx.catId, 'expense');
        return `
          <div class="top-tx-row">
            <span class="top-tx-rank">${i + 1}</span>
            <div class="top-tx-info">
              <strong>${escapeHtml(tx.note)}</strong>
              <span>${escapeHtml(meta.icon)} ${escapeHtml(meta.label)} • ${formatDateIndo(tx.date)}</span>
            </div>
            <strong class="num text-rose">${formatRupiah(tx.absAmount)}</strong>
          </div>
        `;
      }).join('');
    }
  }

  // Perbandingan periode aktif + arsip
  const periods = [
    { label: `${data.periodLabel} (Aktif)`, income: computeTransactionTotals(data.transactions).totalIncome, expense: computeTransactionTotals(data.transactions).totalExpense },
    ...(data.archives || []).slice(0, 5).map((arc) => {
      const t = computeTransactionTotals(arc.transactions);
      return { label: arc.label, income: t.totalIncome, expense: t.totalExpense };
    }),
  ];
  renderPeriodComparisonChart(document.getElementById('chart-period-cmp'), periods);
}
