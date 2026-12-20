// UI Beranda: Hero Net Worth, KPI Universal, Form Keluar/Masuk/Transfer + Split Anti-Minus, Amplop, & Wallet
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  getWalletColorHex,
  getCategoryMeta,
} from '../config.js';
import {
  escapeHtml,
  formatRupiah,
  formatSignedRupiah,
  formatDotNumber,
  parseRupiahInput,
} from '../utils.js';
import {
  state,
  getCurrentData,
  getAccountBalance,
  getAccountLabel,
  hasCashWallet,
  computeFinancialSummary,
  getEffectiveHeadlineConfig,
  resolveHeadlineMetric,
} from '../state.js';

export function populateAccountSelect(selectEl, {
  includeAllOption = false,
  includeEnvelopes = true,
  includeRollover = true,
  excludeKey = '',
  preserveValue = true,
  fallbackValue = '',
} = {}) {
  if (!selectEl) return;
  const data = getCurrentData();
  if (!data) return;

  const prev = preserveValue ? selectEl.value : '';
  const opts = [];
  if (includeAllOption) opts.push('<option value="all">Semua Wallet</option>');
  if (data.envelopes?.length) {
    if (includeEnvelopes && excludeKey !== 'amplop_aktif') {
      const activeEnv = data.envelopes[data.activeEnvelopeIndex] || data.envelopes[0];
      opts.push(`<option value="amplop_aktif">Amplop ${escapeHtml(activeEnv.name)} (${formatRupiah(activeEnv.balance)})</option>`);
    }
    if (includeRollover && excludeKey !== 'rollover') {
      opts.push(`<option value="rollover">Rollover (${formatRupiah(data.rolloverBalance)})</option>`);
    }
  }
  Object.values(data.accounts || {}).forEach((acc) => {
    if (acc.id === excludeKey) return;
    opts.push(`<option value="${escapeHtml(acc.id)}">${escapeHtml(acc.name)} (${formatRupiah(acc.balance)})</option>`);
  });

  if (fallbackValue && !opts.some((o) => o.includes(`value="${escapeHtml(fallbackValue)}"`))) {
    opts.push(`<option value="${escapeHtml(fallbackValue)}">${escapeHtml(fallbackValue)} (Wallet terhapus)</option>`);
  }

  selectEl.innerHTML = opts.join('');
  const target = prev || fallbackValue;
  if (target && [...selectEl.options].some((o) => o.value === target)) {
    selectEl.value = target;
  }
}

export function populateCategorySelect(selectEl, type = 'expense', { includeAll = false, preserveValue = true } = {}) {
  if (!selectEl) return;
  const prev = preserveValue ? selectEl.value : '';
  const list = type === 'income'
    ? INCOME_CATEGORIES
    : type === 'all'
    ? [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES.filter((c) => c.id !== 'lainnya')]
    : EXPENSE_CATEGORIES;

  const opts = [];
  if (includeAll) opts.push('<option value="all">Semua Kategori</option>');
  list.forEach((cat) => {
    opts.push(`<option value="${escapeHtml(cat.id)}">${escapeHtml(cat.icon)} ${escapeHtml(cat.label)}</option>`);
  });
  if (includeAll) {
    opts.push('<option value="transfer">🔁 Transfer</option>');
    opts.push('<option value="investasi">🪙 Valas & Emas</option>');
    opts.push('<option value="penyesuaian">⚖️ Penyesuaian</option>');
  }

  selectEl.innerHTML = opts.join('');
  if (prev && [...selectEl.options].some((o) => o.value === prev)) {
    selectEl.value = prev;
  }
}

export function setTxTypeUI(type = 'expense') {
  const validType = type === 'income' || type === 'transfer' ? type : 'expense';
  const inputType = document.getElementById('input-type');
  if (inputType) inputType.value = validType;

  document.querySelectorAll('[data-tx-tab]').forEach((btn) => {
    const active = btn.dataset.txTab === validType;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  const titleEl = document.getElementById('form-section-title');
  const accLabel = document.getElementById('input-account-label');
  const toWrap = document.getElementById('transfer-to-wrap');
  const feeWrap = document.getElementById('transfer-fee-wrap');
  const catWrap = document.getElementById('input-category-wrap');
  const noteInput = document.getElementById('input-note');
  const submitBtn = document.getElementById('input-submit-btn');
  const splitBox = document.getElementById('split-payment-panel');
  const presetBar = document.getElementById('preset-bar');

  if (validType === 'transfer') {
    if (titleEl) titleEl.textContent = 'Transfer Antar Wallet';
    if (accLabel) accLabel.textContent = 'Dari Wallet / Sumber';
    if (toWrap) toWrap.classList.remove('hidden');
    if (feeWrap) feeWrap.classList.remove('hidden');
    if (catWrap) catWrap.classList.add('hidden');
    if (splitBox) splitBox.classList.add('hidden');
    if (presetBar) presetBar.classList.add('hidden');
    if (noteInput) {
      noteInput.placeholder = 'Top up GoPay, tuker cash, pindah tabungan...';
      noteInput.required = false;
    }
    if (submitBtn) {
      submitBtn.textContent = 'Simpan Transfer';
      submitBtn.className = 'btn btn-primary btn-block';
    }
  } else if (validType === 'income') {
    if (titleEl) titleEl.textContent = 'Catat Penghasilan';
    if (accLabel) accLabel.textContent = 'Masuk ke Wallet';
    if (toWrap) toWrap.classList.add('hidden');
    if (feeWrap) feeWrap.classList.add('hidden');
    if (catWrap) catWrap.classList.remove('hidden');
    if (splitBox) splitBox.classList.add('hidden');
    if (presetBar) presetBar.classList.remove('hidden');
    if (noteInput) {
      noteInput.placeholder = 'Uang saku, gaji, sampingan, refund...';
      noteInput.required = true;
    }
    if (submitBtn) {
      submitBtn.textContent = 'Simpan Penghasilan';
      submitBtn.className = 'btn btn-emerald btn-block';
    }
  } else {
    if (titleEl) titleEl.textContent = 'Catat Pengeluaran';
    if (accLabel) accLabel.textContent = 'Sumber Dana';
    if (toWrap) toWrap.classList.add('hidden');
    if (feeWrap) feeWrap.classList.add('hidden');
    if (catWrap) catWrap.classList.remove('hidden');
    if (presetBar) presetBar.classList.remove('hidden');
    if (noteInput) {
      noteInput.placeholder = 'Makan siang, parkir, bensin, belanja...';
      noteInput.required = true;
    }
    if (submitBtn) {
      submitBtn.textContent = 'Simpan Pengeluaran';
      submitBtn.className = 'btn btn-primary btn-block';
    }
  }

  if (getCurrentData()) {
    populateAccountSelect(document.getElementById('input-account'), {
      includeEnvelopes: validType !== 'income',
      includeRollover: true,
      preserveValue: true,
    });
    if (validType === 'transfer') {
      const fromKey = document.getElementById('input-account')?.value || '';
      populateAccountSelect(document.getElementById('transfer-to'), {
        includeEnvelopes: true,
        includeRollover: true,
        excludeKey: fromKey,
        preserveValue: true,
      });
    } else {
      populateCategorySelect(document.getElementById('input-category'), validType, { preserveValue: false });
    }
    renderPresetBar();
    updateBalanceHelperUI();
  }
}

export function renderPresetBar() {
  const data = getCurrentData();
  const bar = document.getElementById('preset-bar');
  if (!data || !bar) return;

  const currentType = document.getElementById('input-type')?.value || 'expense';
  if (currentType === 'transfer') {
    bar.innerHTML = '';
    return;
  }

  const presets = (data.presets || []).filter((p) => p.type === currentType);
  const chips = presets.map((p) => {
    const meta = getCategoryMeta(p.category, p.type);
    return `<button type="button" class="chip" data-apply-preset="${escapeHtml(p.id)}">${escapeHtml(meta.icon)} ${escapeHtml(p.label)} • ${formatDotNumber(p.amount)}</button>`;
  });

  if (!presets.length && currentType === 'expense') {
    chips.push(
      `<button type="button" class="chip" data-quick-amt="10000">10rb</button>`,
      `<button type="button" class="chip" data-quick-amt="15000">15rb</button>`,
      `<button type="button" class="chip" data-quick-amt="25000">25rb</button>`,
      `<button type="button" class="chip" data-quick-amt="50000">50rb</button>`
    );
  } else if (!presets.length && currentType === 'income') {
    chips.push(
      `<button type="button" class="chip chip-emerald" data-quick-amt="50000">+50rb</button>`,
      `<button type="button" class="chip chip-emerald" data-quick-amt="100000">+100rb</button>`,
      `<button type="button" class="chip chip-emerald" data-quick-amt="500000">+500rb</button>`
    );
  }

  chips.push(`<button type="button" class="chip chip-ghost" data-action="open-presets" title="Atur Preset Cepat">⚙ Preset</button>`);
  bar.innerHTML = chips.join('');
}

export function updateBalanceHelperUI() {
  const data = getCurrentData();
  const helper = document.getElementById('balance-helper');
  const warning = document.getElementById('anti-minus-alert');
  const splitPanel = document.getElementById('split-payment-panel');
  const splitToggle = document.getElementById('split-enabled');
  if (!data || !helper || !warning) return;

  const txType = document.getElementById('input-type')?.value || 'expense';
  const accountKey = document.getElementById('input-account')?.value || '';
  const amt = parseRupiahInput(document.getElementById('input-amount')?.value) || 0;
  const fee = txType === 'transfer' ? (parseRupiahInput(document.getElementById('transfer-fee')?.value) || 0) : 0;
  const bal = getAccountBalance(data, accountKey);

  if (bal === null) {
    helper.textContent = '';
    warning.classList.add('hidden');
    return;
  }

  helper.innerHTML = `Saldo tersedia: <strong class="num">${formatRupiah(bal)}</strong>`;

  const needed = txType === 'transfer' ? amt + fee : amt;
  const isShort = (txType === 'expense' || txType === 'transfer') && needed > 0 && needed > bal;
  const preventNeg = data.settings?.preventNegative !== false;
  const usingSplit = txType === 'expense' && splitToggle?.checked;

  if (usingSplit && splitPanel) {
    splitPanel.classList.remove('hidden');
    const secondKey = document.getElementById('split-account')?.value || '';
    const secondAmt = parseRupiahInput(document.getElementById('split-amount')?.value) || 0;
    const firstAmt = Math.max(0, amt - secondAmt);
    const secondBal = getAccountBalance(data, secondKey) ?? 0;
    const summaryEl = document.getElementById('split-summary');
    if (summaryEl) {
      summaryEl.innerHTML = `${escapeHtml(getAccountLabel(data, accountKey))}: <strong>${formatRupiah(firstAmt)}</strong> (sisa ${formatRupiah(bal - firstAmt)}) • ${escapeHtml(getAccountLabel(data, secondKey))}: <strong>${formatRupiah(secondAmt)}</strong> (sisa ${formatRupiah(secondBal - secondAmt)})`;
    }
    warning.classList.add('hidden');
    return;
  }

  if (splitPanel) splitPanel.classList.add('hidden');

  if (isShort && preventNeg) {
    const shortage = needed - bal;
    warning.classList.remove('hidden');
    const actionsHtml = txType === 'expense'
      ? `<button type="button" class="btn-inline" data-action="use-remaining" data-remaining="${Math.max(0, bal)}">Pakai Sisa</button>
         <button type="button" class="btn-inline btn-inline-accent" data-action="enable-split" data-shortage="${shortage}">Split 2 Sumber</button>`
      : `<button type="button" class="btn-inline" data-action="use-remaining" data-remaining="${Math.max(0, bal - fee)}">Pakai Maks</button>`;
    warning.innerHTML = `
      <span>Saldo kurang <strong>${formatRupiah(shortage)}</strong> (anti-minus aktif).</span>
      <div class="alert-actions">${actionsHtml}</div>
    `;
  } else {
    warning.classList.add('hidden');
  }
}

export function renderHeaderAndSummary() {
  const profile = state.currentProfile;
  const data = getCurrentData();
  if (!profile || !data) return;

  const summary = computeFinancialSummary(data, state.rates);
  const subtitleEl = document.getElementById('profile-subtitle');
  if (subtitleEl) {
    const envTxt = data.envelopes?.length ? ` • ${data.envelopes.length} Amplop` : '';
    subtitleEl.textContent = `${profile.name} • ${data.periodLabel} • ${summary.walletCount} Wallet${envTxt}`;
  }

  // Hero Card (customizable headline + 3 shortcut slots)
  const headlineCfg = getEffectiveHeadlineConfig(data);
  const mainMetric = resolveHeadlineMetric(data, summary, headlineCfg.main);
  const mainLabelEl = document.getElementById('hero-main-label');
  if (mainLabelEl) mainLabelEl.textContent = mainMetric.label;
  const netWorthEl = document.getElementById('hero-net-worth');
  if (netWorthEl) netWorthEl.textContent = formatRupiah(mainMetric.value);

  const slotsGrid = document.getElementById('hero-slots-grid');
  if (slotsGrid) {
    slotsGrid.innerHTML = headlineCfg.slots.map((slotKey, idx) => {
      const m = resolveHeadlineMetric(data, summary, slotKey);
      const dot = m.dotColor
        ? `<span class="hero-slot-dot" style="background:${escapeHtml(m.dotColor)}"></span>`
        : '';
      return `
        <button type="button" class="hero-slot-btn" data-action="open-headline-config" data-headline-slot="${idx}" title="Klik untuk ubah slot ${idx + 1}">
          <span class="hero-slot-head">
            <span class="hero-mini-label">${dot}${escapeHtml(m.label)}</span>
            <span class="hero-slot-edit" aria-hidden="true">✎</span>
          </span>
          <span class="hero-mini-val num">${formatRupiah(m.value)}</span>
        </button>
      `;
    }).join('');
  }

  const cyclePill = document.getElementById('hero-cycle-pill');
  if (cyclePill) {
    const safeText = `Aman jajan ${formatRupiah(summary.safeDailySpend)}/hari`;
    cyclePill.textContent = `${summary.daysToNextCycle} hari lagi ke tgl ${summary.cycleStartDay} • ${safeText}`;
  }

  // 4 KPI Cards universal
  const heroKeys = new Set([headlineCfg.main, ...headlineCfg.slots]);
  const kpiCashLabel = document.getElementById('stat-liquid-label');
  const kpiCash = document.getElementById('stat-liquid-total');
  const kpiCashSub = document.getElementById('stat-liquid-sub');
  if (heroKeys.has('total_liquid') && !heroKeys.has('assets_value') && data.envelopes?.length && (data.assets || []).length > 0) {
    if (kpiCashLabel) kpiCashLabel.textContent = 'Aset Valas & Emas';
    if (kpiCash) kpiCash.textContent = formatRupiah(summary.totalAssetsValue);
    if (kpiCashSub) kpiCashSub.textContent = summary.totalAssetsCost > 0
      ? `P&L: ${formatSignedRupiah(summary.totalAssetsPnl)}`
      : `${(data.assets || []).length} aset tercatat`;
  } else if (heroKeys.has('total_liquid') && !heroKeys.has('total_accounts')) {
    if (kpiCashLabel) kpiCashLabel.textContent = 'Total Saldo Wallet';
    if (kpiCash) kpiCash.textContent = formatRupiah(summary.totalAccounts);
    if (kpiCashSub) kpiCashSub.textContent = `${summary.walletCount} wallet • ${summary.txCount} catatan`;
  } else {
    if (kpiCashLabel) kpiCashLabel.textContent = 'Total Dana Cair';
    if (kpiCash) kpiCash.textContent = formatRupiah(summary.totalLiquid);
    if (kpiCashSub) kpiCashSub.textContent = `${summary.walletCount} wallet • ${summary.txCount} catatan`;
  }

  const kpiIn = document.getElementById('stat-income-total');
  if (kpiIn) kpiIn.textContent = formatRupiah(summary.totalIncome);
  const kpiInSub = document.getElementById('stat-income-sub');
  if (kpiInSub) kpiInSub.textContent = summary.totalTransfer > 0
    ? `Transfer internal: ${formatRupiah(summary.totalTransfer)}`
    : 'Pemasukan murni periode ini';

  const kpiOut = document.getElementById('stat-expense-total');
  if (kpiOut) kpiOut.textContent = formatRupiah(summary.totalExpense);
  const kpiOutSub = document.getElementById('stat-expense-sub');
  if (kpiOutSub) {
    const budget = data.settings?.monthlyBudget || 0;
    if (budget > 0) {
      const pct = Math.round((summary.totalExpense / budget) * 100);
      kpiOutSub.textContent = `${pct}% dari target ${formatRupiah(budget)}`;
    } else {
      kpiOutSub.textContent = `Arus kas: ${formatSignedRupiah(summary.netCashflow)}`;
    }
  }

  const card4Label = document.getElementById('stat-card4-label');
  const card4Val = document.getElementById('stat-card4-val');
  const card4Sub = document.getElementById('stat-card4-sub');
  if (data.envelopes?.length) {
    const activeEnv = data.envelopes[data.activeEnvelopeIndex] || data.envelopes[0];
    if (card4Label) card4Label.textContent = `Amplop ${activeEnv.name}`;
    if (card4Val) card4Val.textContent = formatRupiah(activeEnv.balance);
    if (card4Sub) card4Sub.textContent = `Rollover: ${formatRupiah(data.rolloverBalance)}`;
  } else {
    if (card4Label) card4Label.textContent = 'Aset Valas & Emas';
    if (card4Val) card4Val.textContent = formatRupiah(summary.totalAssetsValue);
    if (card4Sub) card4Sub.textContent = summary.totalAssetsCost > 0
      ? `P&L: ${formatSignedRupiah(summary.totalAssetsPnl)}`
      : `${(data.assets || []).length} aset tercatat`;
  }
}

export function renderEnvelopes() {
  const data = getCurrentData();
  const section = document.getElementById('envelope-section');
  const setupBtn = document.getElementById('setup-envelopes-btn');
  if (!data || !section) return;

  const hasEnvelopes = Boolean(data.envelopes?.length);
  section.classList.toggle('hidden', !hasEnvelopes);
  if (setupBtn) setupBtn.classList.toggle('hidden', hasEnvelopes);
  if (!hasEnvelopes) return;

  const totalEnvInit = data.envelopes.reduce((s, e) => s + (e.initial || 0), 0);
  const titleEl = document.getElementById('envelope-section-title');
  if (titleEl) titleEl.textContent = `Amplop Mingguan (${formatRupiah(totalEnvInit)})`;

  const grid = document.getElementById('envelopes-grid');
  if (grid) {
    grid.innerHTML = data.envelopes.map((env) => {
      const isActive = env.status === 'active';
      const isCompleted = env.status === 'completed';
      const pct = env.initial > 0 ? Math.max(0, Math.min(100, Math.round((env.balance / env.initial) * 100))) : 0;
      const statusText = isActive ? 'Aktif' : isCompleted ? 'Selesai' : 'Terkunci';
      return `
        <div class="env-card ${isActive ? 'is-active' : isCompleted ? 'is-done' : ''}">
          <div class="env-card-head">
            <span class="env-name">${escapeHtml(env.name)}</span>
            <span class="env-status">${statusText}</span>
          </div>
          <div class="env-balance num ${env.balance < 0 ? 'text-rose' : ''}">${formatRupiah(env.balance)}</div>
          <div class="progress-track progress-sm"><div class="progress-fill ${pct < 15 ? 'is-low' : pct < 35 ? 'is-mid' : 'is-amber'}" style="width:${pct}%"></div></div>
        </div>
      `;
    }).join('');
  }

  const rollEl = document.getElementById('rollover-balance');
  if (rollEl) rollEl.textContent = formatRupiah(data.rolloverBalance || 0);
}

export function renderAccounts() {
  const data = getCurrentData();
  const container = document.getElementById('accounts-list');
  const addCashBtn = document.getElementById('quick-add-cash-btn');
  if (!data || !container) return;

  if (addCashBtn) {
    addCashBtn.classList.toggle('hidden', hasCashWallet(data));
  }

  const wallets = Object.values(data.accounts || {});
  const canDelete = wallets.length > 1 || (data.envelopes?.length || 0) > 0;

  container.innerHTML = wallets.map((acc) => {
    const pct = acc.initial > 0 ? Math.max(0, Math.min(100, Math.round((acc.balance / acc.initial) * 100))) : (acc.balance > 0 ? 100 : 0);
    const barColor = acc.balance <= 0
      ? '#f43f5e'
      : acc.initial > 0 && pct < 15
      ? '#f43f5e'
      : acc.initial > 0 && pct < 35
      ? '#f59e0b'
      : getWalletColorHex(acc.color);

    const deleteBtn = canDelete
      ? `<button type="button" class="icon-btn-xs danger" data-action="delete-wallet" data-wallet-id="${escapeHtml(acc.id)}" title="Hapus Wallet">✕</button>`
      : '';

    return `
      <div class="wallet-card">
        <div class="wallet-head">
          <div class="wallet-title">
            <span class="wallet-dot" style="background:${getWalletColorHex(acc.color)}"></span>
            <span class="wallet-name">${escapeHtml(acc.name)}</span>
          </div>
          <div class="wallet-actions">
            <span class="wallet-pct num">${pct}%</span>
            <button type="button" class="icon-btn-xs" data-action="edit-wallet" data-wallet-id="${escapeHtml(acc.id)}" title="Edit Wallet">Edit</button>
            ${deleteBtn}
          </div>
        </div>
        <div class="wallet-balance num ${acc.balance < 0 ? 'text-rose' : ''}">
          ${formatRupiah(acc.balance)}
          <span class="wallet-init">/ ${formatRupiah(acc.initial)}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%; background:${barColor}"></div>
        </div>
      </div>
    `;
  }).join('');
}

export function renderDashboard() {
  if (!getCurrentData()) return;
  renderHeaderAndSummary();
  renderEnvelopes();
  renderAccounts();
  renderPresetBar();

  const txType = document.getElementById('input-type')?.value || 'expense';
  populateAccountSelect(document.getElementById('input-account'), {
    includeEnvelopes: txType !== 'income',
    includeRollover: true,
    preserveValue: true,
  });
  if (txType === 'transfer') {
    const fromKey = document.getElementById('input-account')?.value || '';
    populateAccountSelect(document.getElementById('transfer-to'), {
      includeEnvelopes: true,
      includeRollover: true,
      excludeKey: fromKey,
      preserveValue: true,
    });
  }
  const splitSel = document.getElementById('split-account');
  if (splitSel) {
    const primaryKey = document.getElementById('input-account')?.value || '';
    populateAccountSelect(splitSel, {
      includeEnvelopes: true,
      includeRollover: true,
      excludeKey: primaryKey,
      preserveValue: true,
    });
  }
  updateBalanceHelperUI();
}
