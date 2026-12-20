// Pengelola semua Modal (aksesibel: Esc untuk tutup, klik backdrop untuk tutup, validasi aman)
import { WALLET_COLORS, EXPENSE_CATEGORIES, INCOME_CATEGORIES, getAssetSpec } from '../config.js';
import {
  escapeHtml,
  formatRupiah,
  formatDotNumber,
  formatAssetQty,
  getSuggestedPeriodLabel,
} from '../utils.js';
import {
  state,
  getCurrentData,
  getAccountLabel,
  computeFinancialSummary,
  HEADLINE_GLOBAL_METRICS,
  getHeadlineWalletGroups,
  getEffectiveHeadlineConfig,
  formatWalletHeadlineLabel,
} from '../state.js';
import { populateAccountSelect, populateCategorySelect } from './dashboard.js';
import { getSupportedAssetOptionsHtml } from './assets.js';

let confirmCallback = null;
let confirmNeedsPw = false;

export function showModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('hidden');
  el.classList.add('is-open');
  el.setAttribute('aria-hidden', 'false');
}

export function hideModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('is-open');
  el.classList.add('hidden');
  el.setAttribute('aria-hidden', 'true');
}

export function closeTopOpenModal() {
  const openModals = [...document.querySelectorAll('.modal-backdrop.is-open')];
  if (!openModals.length) return false;
  const top = openModals[openModals.length - 1];
  hideModal(top.id);
  if (top.id === 'confirm-modal') {
    confirmCallback = null;
    confirmNeedsPw = false;
  }
  return true;
}

export function openConfirmModal(title, message, onConfirm, { requirePassword = false, okLabel = 'Ya', danger = false } = {}) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-message').textContent = message;
  const okBtn = document.getElementById('confirm-ok');
  okBtn.textContent = okLabel;
  okBtn.className = danger ? 'btn btn-danger btn-sm' : 'btn btn-primary btn-sm';

  confirmCallback = onConfirm;
  confirmNeedsPw = Boolean(requirePassword);

  const pwWrap = document.getElementById('confirm-password-wrap');
  const pwInput = document.getElementById('confirm-password-input');
  pwWrap.classList.toggle('hidden', !confirmNeedsPw);
  pwInput.value = '';
  showModal('confirm-modal');
  if (confirmNeedsPw) setTimeout(() => pwInput.focus(), 40);
}

export function closeConfirmModal() {
  hideModal('confirm-modal');
  confirmCallback = null;
  confirmNeedsPw = false;
}

export async function runConfirmOk() {
  if (!confirmCallback) return closeConfirmModal();
  const pw = confirmNeedsPw ? document.getElementById('confirm-password-input').value : undefined;
  const okBtn = document.getElementById('confirm-ok');
  okBtn.disabled = true;
  try {
    const res = await confirmCallback(pw);
    if (res !== false) closeConfirmModal();
  } finally {
    okBtn.disabled = false;
  }
}

export function openRegisterModal() {
  document.getElementById('new-acc-name').value = '';
  document.getElementById('new-acc-balance').value = '0';
  document.getElementById('new-acc-password').value = '';
  document.getElementById('new-acc-include-cash').checked = true;
  showModal('new-account-modal');
  setTimeout(() => document.getElementById('new-acc-name').focus(), 40);
}

export function openWalletModal(walletId = null) {
  const data = getCurrentData();
  if (!data) return;
  const colorSel = document.getElementById('wallet-color');
  if (colorSel) {
    colorSel.innerHTML = WALLET_COLORS.map(
      (c) => `<option value="${c.id}">${c.label}</option>`
    ).join('');
  }

  const editInput = document.getElementById('wallet-edit-id');
  const nameInput = document.getElementById('wallet-name');
  const initInput = document.getElementById('wallet-initial');
  const balInput = document.getElementById('wallet-balance');
  const syncWrap = document.getElementById('wallet-sync-wrap');
  const syncChk = document.getElementById('wallet-sync-tx');
  const titleEl = document.getElementById('wallet-modal-title');
  const submitBtn = document.getElementById('wallet-submit-btn');

  if (walletId && data.accounts[walletId]) {
    const w = data.accounts[walletId];
    editInput.value = w.id;
    nameInput.value = w.name;
    initInput.value = formatDotNumber(w.initial);
    balInput.value = formatDotNumber(w.balance);
    if (colorSel) colorSel.value = WALLET_COLORS.some((c) => c.id === w.color) ? w.color : WALLET_COLORS[0].id;
    syncWrap.classList.remove('hidden');
    syncChk.checked = true;
    titleEl.textContent = 'Edit Wallet';
    submitBtn.textContent = 'Simpan';
  } else {
    editInput.value = '';
    nameInput.value = '';
    initInput.value = '0';
    balInput.value = '0';
    if (colorSel) colorSel.value = WALLET_COLORS[Object.keys(data.accounts).length % WALLET_COLORS.length].id;
    syncWrap.classList.add('hidden');
    syncChk.checked = false;
    titleEl.textContent = 'Tambah Wallet';
    submitBtn.textContent = 'Tambah';
  }
  showModal('wallet-modal');
  setTimeout(() => nameInput.focus(), 40);
}

export function openEnvelopeSetupModal() {
  const data = getCurrentData();
  if (!data) return;
  const count = data.envelopes?.length || 4;
  const amount = data.envelopes?.[0]?.initial || 100000;
  document.getElementById('env-setup-count').value = String(count);
  document.getElementById('env-setup-amount').value = formatDotNumber(amount);
  showModal('envelope-setup-modal');
  setTimeout(() => document.getElementById('env-setup-count').focus(), 40);
}

export function openRolloverTransferModal() {
  const data = getCurrentData();
  if (!data) return;
  populateAccountSelect(document.getElementById('rollover-target'), {
    includeEnvelopes: false,
    includeRollover: false,
    preserveValue: false,
  });
  document.getElementById('rollover-available').textContent = formatRupiah(data.rolloverBalance || 0);
  document.getElementById('rollover-amount').value = formatDotNumber(Math.max(0, data.rolloverBalance || 0));
  document.getElementById('rollover-note').value = '';
  showModal('rollover-modal');
  setTimeout(() => document.getElementById('rollover-amount').focus(), 40);
}

export function openNewMonthModal() {
  const data = getCurrentData();
  if (!data) return;
  document.getElementById('new-month-label').value = getSuggestedPeriodLabel(data.periodLabel);
  document.querySelector('input[name="new-month-mode"][value="same_rollover"]').checked = true;
  document.getElementById('new-month-fresh-balance').value = '0';
  document.getElementById('new-month-reset-env').checked = true;
  toggleNewMonthModeUI();
  showModal('new-month-modal');
  setTimeout(() => document.getElementById('new-month-label').focus(), 40);
}

export function toggleNewMonthModeUI() {
  const mode = document.querySelector('input[name="new-month-mode"]:checked')?.value || 'same_rollover';
  const data = getCurrentData();
  document.getElementById('new-month-fresh-wrap').classList.toggle('hidden', mode !== 'fresh');
  const envWrap = document.getElementById('new-month-reset-env-wrap');
  if (envWrap) {
    envWrap.classList.toggle('hidden', mode !== 'same_rollover' || !data?.envelopes?.length);
  }
}

export function setEditTxTypeUI(type = 'expense', keepSelected = true) {
  const valid = type === 'income' || type === 'transfer' ? type : 'expense';
  document.getElementById('edit-type').value = valid;
  document.querySelectorAll('[data-edit-tab]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.editTab === valid);
  });

  const toWrap = document.getElementById('edit-to-wrap');
  const feeWrap = document.getElementById('edit-fee-wrap');
  const catWrap = document.getElementById('edit-category-wrap');
  toWrap.classList.toggle('hidden', valid !== 'transfer');
  feeWrap.classList.toggle('hidden', valid !== 'transfer');
  catWrap.classList.toggle('hidden', valid === 'transfer');

  if (valid !== 'transfer') {
    populateCategorySelect(document.getElementById('edit-category'), valid, { preserveValue: keepSelected });
  }
}

export function openEditTxModal(txId) {
  const data = getCurrentData();
  if (!data) return;
  const tx = data.transactions.find((t) => t.id === txId);
  if (!tx) return;

  const isAssetTx = tx.type === 'asset_buy' || tx.type === 'asset_sell';
  const uiType = tx.type === 'transfer'
    ? 'transfer'
    : tx.type === 'income' || (tx.isBalanceSync && (tx.signedDelta ?? 0) > 0)
    ? 'income'
    : 'expense';

  document.getElementById('edit-id').value = tx.id;
  document.getElementById('edit-amount').value = formatDotNumber(tx.amount);
  document.getElementById('edit-date').value = tx.date;
  document.getElementById('edit-note').value = tx.note;
  document.getElementById('edit-fee').value = tx.transferFee ? formatDotNumber(tx.transferFee) : '';

  const typeTabsWrap = document.getElementById('edit-type-tabs');
  if (typeTabsWrap) typeTabsWrap.classList.toggle('hidden', isAssetTx);

  populateAccountSelect(document.getElementById('edit-account'), {
    includeEnvelopes: true,
    includeRollover: true,
    preserveValue: false,
    fallbackValue: tx.accountKey,
  });
  document.getElementById('edit-account').value = tx.accountKey;

  populateAccountSelect(document.getElementById('edit-to-account'), {
    includeEnvelopes: true,
    includeRollover: true,
    preserveValue: false,
    fallbackValue: tx.toAccountKey || '',
  });
  if (tx.toAccountKey) document.getElementById('edit-to-account').value = tx.toAccountKey;

  setEditTxTypeUI(uiType, false);
  if (tx.category && uiType !== 'transfer') {
    const catSel = document.getElementById('edit-category');
    if ([...catSel.options].some((o) => o.value === tx.category)) catSel.value = tx.category;
  }

  // Simpan note tipe asli jika asset tx
  document.getElementById('edit-form').dataset.originalType = isAssetTx ? tx.type : '';
  showModal('edit-modal');
}

export function openAssetModal({ mode = 'record', assetId = null } = {}) {
  const data = getCurrentData();
  if (!data) return;
  const asset = assetId ? (data.assets || []).find((a) => a.id === assetId) : null;
  const titleEl = document.getElementById('asset-modal-title');
  const submitBtn = document.getElementById('asset-submit-btn');
  const modeInput = document.getElementById('asset-mode');
  const idInput = document.getElementById('asset-id');
  const codeSel = document.getElementById('asset-code');
  const nameInput = document.getElementById('asset-name');
  const qtyWrap = document.getElementById('asset-qty-wrap');
  const totalWrap = document.getElementById('asset-total-wrap');
  const totalLabel = document.getElementById('asset-total-label');
  const walletWrap = document.getElementById('asset-wallet-wrap');
  const walletLabel = document.getElementById('asset-wallet-label');
  const customRateWrap = document.getElementById('asset-custom-rate-wrap');
  const noteWrap = document.getElementById('asset-note-wrap');
  const modeSwitchWrap = document.getElementById('asset-mode-switch');
  const infoLine = document.getElementById('asset-current-info');

  modeInput.value = mode;
  idInput.value = asset ? asset.id : '';
  codeSel.innerHTML = getSupportedAssetOptionsHtml(asset ? asset.code : 'USD');
  codeSel.disabled = Boolean(asset);

  document.getElementById('asset-qty').value = '';
  document.getElementById('asset-total-idr').value = '';
  document.getElementById('asset-note').value = '';
  document.getElementById('asset-custom-rate').value = asset?.customRateIdr ? formatDotNumber(asset.customRateIdr) : '';
  nameInput.value = asset ? asset.name : 'bluValas USD';

  populateAccountSelect(document.getElementById('asset-wallet'), {
    includeEnvelopes: false,
    includeRollover: true,
    preserveValue: false,
  });

  modeSwitchWrap.classList.toggle('hidden', Boolean(asset));
  infoLine.classList.toggle('hidden', !asset);
  if (asset) {
    const spec = getAssetSpec(asset.code);
    infoLine.textContent = `Kepemilikan saat ini: ${formatAssetQty(asset.quantity, asset.code)} • Modal: ${formatRupiah(asset.costBasisIdr)} • Kurs pasar: ${formatRupiah(state.rates.ratesIdr?.[asset.code] || spec.defaultRateIdr)}`;
  }

  document.querySelectorAll('[data-asset-mode-btn]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.assetModeBtn === mode);
  });

  if (mode === 'edit') {
    titleEl.textContent = `Atur Kurs: ${asset?.name || ''}`;
    qtyWrap.classList.add('hidden');
    totalWrap.classList.add('hidden');
    walletWrap.classList.add('hidden');
    noteWrap.classList.add('hidden');
    customRateWrap.classList.remove('hidden');
    submitBtn.textContent = 'Simpan Kurs';
  } else if (mode === 'sell') {
    titleEl.textContent = `Jual ${asset?.name || 'Aset'}`;
    qtyWrap.classList.remove('hidden');
    totalWrap.classList.remove('hidden');
    totalLabel.textContent = 'Diterima (Rp)';
    walletWrap.classList.remove('hidden');
    walletLabel.textContent = 'Masuk ke Wallet';
    noteWrap.classList.remove('hidden');
    customRateWrap.classList.add('hidden');
    submitBtn.textContent = 'Simpan Penjualan';
  } else if (mode === 'buy') {
    titleEl.textContent = asset ? `Beli Tambahan ${asset.name}` : 'Beli Valas / Emas';
    qtyWrap.classList.remove('hidden');
    totalWrap.classList.remove('hidden');
    totalLabel.textContent = 'Total Dibayar (Rp)';
    walletWrap.classList.remove('hidden');
    walletLabel.textContent = 'Sumber Dana Wallet';
    noteWrap.classList.remove('hidden');
    customRateWrap.classList.remove('hidden');
    submitBtn.textContent = 'Beli Aset';
  } else {
    titleEl.textContent = 'Catat Aset Sudah Dimiliki';
    qtyWrap.classList.remove('hidden');
    totalWrap.classList.remove('hidden');
    totalLabel.textContent = 'Modal Beli Awal (Rp)';
    walletWrap.classList.add('hidden');
    noteWrap.classList.remove('hidden');
    customRateWrap.classList.remove('hidden');
    submitBtn.textContent = 'Simpan Aset';
  }

  showModal('asset-modal');
}

export function openPresetModal() {
  const data = getCurrentData();
  if (!data) return;
  renderPresetModalList();
  populateAccountSelect(document.getElementById('preset-account'), {
    includeEnvelopes: true,
    includeRollover: true,
    preserveValue: false,
  });
  populateCategorySelect(document.getElementById('preset-category'), 'expense', { preserveValue: false });
  document.getElementById('preset-type').value = 'expense';
  document.getElementById('preset-label').value = '';
  document.getElementById('preset-amount').value = '';
  document.getElementById('preset-note').value = '';
  showModal('preset-modal');
}

export function renderPresetModalList() {
  const data = getCurrentData();
  const listEl = document.getElementById('preset-manager-list');
  if (!data || !listEl) return;
  const presets = data.presets || [];
  if (!presets.length) {
    listEl.innerHTML = `<p class="empty-state">Belum ada preset pribadi. Tambah di bawah agar catat rutin makin cepat!</p>`;
    return;
  }
  listEl.innerHTML = presets.map((p) => {
    const typeBadge = p.type === 'income' ? 'badge-emerald' : 'badge-muted';
    const accLabel = p.accountKey ? getAccountLabel(data, p.accountKey) : '-';
    return `
      <div class="preset-row">
        <div>
          <strong>${escapeHtml(p.label)}</strong>
          <span class="preset-sub">${escapeHtml(accLabel)} • ${formatRupiah(p.amount)}</span>
        </div>
        <div class="preset-row-right">
          <span class="badge ${typeBadge}">${p.type === 'income' ? 'Masuk' : 'Keluar'}</span>
          <button type="button" class="icon-btn-xs danger" data-action="delete-preset" data-preset-id="${escapeHtml(p.id)}">Hapus</button>
        </div>
      </div>
    `;
  }).join('');
}

export function openHeadlineModal(focusSlot = null) {
  const data = getCurrentData();
  if (!data) return;

  const summary = computeFinancialSummary(data, state.rates);
  const groups = getHeadlineWalletGroups(data, summary);
  const groupOptsHtml = groups.length
    ? `<optgroup label="Gabungan Wallet">${groups
        .map((g) => `<option value="${escapeHtml(g.key)}">${escapeHtml(g.optionLabel)} (${formatRupiah(g.value)})</option>`)
        .join('')}</optgroup>`
    : '';
  const walletOpts = Object.values(data.accounts || {})
    .map((acc) => `<option value="wallet:${escapeHtml(acc.id)}">${escapeHtml(formatWalletHeadlineLabel(acc.name))} (${formatRupiah(acc.balance)})</option>`)
    .join('');
  const globalOpts = HEADLINE_GLOBAL_METRICS
    .map((m) => `<option value="${escapeHtml(m.key)}">${escapeHtml(m.optionLabel)}</option>`)
    .join('');
  const optionsHtml = `
    ${groupOptsHtml}
    <optgroup label="Wallet">${walletOpts}</optgroup>
    <optgroup label="Ringkasan">${globalOpts}</optgroup>
  `;

  const current = getEffectiveHeadlineConfig(data);
  const mainSel = document.getElementById('headline-main');
  if (mainSel) {
    mainSel.innerHTML = optionsHtml;
    mainSel.value = current.main;
  }
  [0, 1, 2].forEach((idx) => {
    const sel = document.getElementById(`headline-slot-${idx}`);
    if (!sel) return;
    sel.innerHTML = optionsHtml;
    sel.value = current.slots[idx];
  });

  showModal('headline-modal');
  const focusId = focusSlot === 'main'
    ? 'headline-main'
    : (focusSlot === '0' || focusSlot === '1' || focusSlot === '2')
    ? `headline-slot-${focusSlot}`
    : null;
  if (focusId) setTimeout(() => document.getElementById(focusId)?.focus(), 40);
}

export function openSettingsModal() {
  const profile = state.currentProfile;
  const data = getCurrentData();
  if (!profile || !data) return;

  document.getElementById('settings-username').textContent = profile.name;
  document.getElementById('settings-cycle-day').value = String(data.settings?.cycleStartDay || 1);
  document.getElementById('settings-budget').value = formatDotNumber(data.settings?.monthlyBudget || 0);
  document.getElementById('settings-prevent-neg').checked = data.settings?.preventNegative !== false;
  showModal('settings-modal');
}

export function openPasswordModal() {
  document.getElementById('old-password-input').value = '';
  document.getElementById('password-input').value = '';
  showModal('password-modal');
  setTimeout(() => document.getElementById('old-password-input').focus(), 40);
}

export function populatePresetCategoryByType(type) {
  const list = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const sel = document.getElementById('preset-category');
  if (!sel) return;
  sel.innerHTML = list.map((c) => `<option value="${c.id}">${c.icon} ${c.label}</option>`).join('');
}
