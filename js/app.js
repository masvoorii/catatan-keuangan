// Entry point Catatan Keuangan (Zero-build native ES Modules, Event Delegation, PWA)
import { THEME_KEY, STORAGE_PREFIX, getAssetSpec } from './config.js';
import {
  subscribeAuth,
  subscribeUserProfile,
  loginUser,
  registerUser,
  logoutUser,
  changeUserPassword,
  deleteUserAccount,
  writeFullProfile,
  patchProfileData,
  emailToUsername,
  mapAuthError,
} from './firebase.js';
import {
  getToday,
  attachAutoDotFormat,
  parseRupiahInput,
  parseDecimalInput,
  formatRupiah,
  formatDotNumber,
  exportProfileJson,
  exportProfileExcel,
  generateId,
} from './utils.js';
import { refreshMarketRates, getAssetValuation } from './rates.js';
import {
  state,
  configurePersistence,
  isSessionUnlocked,
  getCurrentData,
  normalizeProfile,
  validateImportPayload,
  getBlankCanvasState,
  createCustomEnvelopes,
  loadCachedProfile,
  saveCachedProfileLocal,
  saveState,
  ensureCashWallet,
  addExpenseOrIncome,
  addTransfer,
  transferRollover,
  buyOrRecordAsset,
  sellAsset,
  editTransaction,
  deleteTransaction,
  restoreUndoSnapshot,
  startNewMonth,
  computeFinancialSummary,
} from './state.js';
import { showToast } from './ui/toast.js';
import {
  renderDashboard,
  setTxTypeUI,
  populateAccountSelect,
  updateBalanceHelperUI,
} from './ui/dashboard.js';
import { populateTransactionFilters, renderTransactions } from './ui/transactions.js';
import { renderAssetsView } from './ui/assets.js';
import { renderAnalytics } from './ui/analytics.js';
import {
  hideModal,
  closeTopOpenModal,
  openConfirmModal,
  closeConfirmModal,
  runConfirmOk,
  openRegisterModal,
  openWalletModal,
  openEnvelopeSetupModal,
  openRolloverTransferModal,
  openNewMonthModal,
  toggleNewMonthModeUI,
  openEditTxModal,
  setEditTxTypeUI,
  openAssetModal,
  openPresetModal,
  renderPresetModalList,
  openHeadlineModal,
  openSettingsModal,
  openPasswordModal,
  populatePresetCategoryByType,
} from './ui/modals.js';

let unsubscribeDb = null;

configurePersistence({
  writeFull: (uid, profile) => writeFullProfile(uid, profile),
  patchData: (uid, patch) => patchProfileData(uid, patch),
  onSyncError: () => {
    setSyncStatus('offline');
    showToast('Gagal sinkron ke cloud. Data tetap aman di perangkat ini.', 'warning');
  },
});

function setSyncStatus(status) {
  const badges = [document.getElementById('sync-badge'), document.getElementById('welcome-sync-badge')];
  badges.forEach((b) => {
    if (!b) return;
    if (status === 'online') {
      b.textContent = 'Cloud Sync';
      b.className = 'sync-badge is-online';
    } else if (status === 'offline') {
      b.textContent = 'Offline';
      b.className = 'sync-badge is-offline';
    } else {
      b.textContent = 'Siap';
      b.className = 'sync-badge';
    }
  });
}

function updateScreenGate(phase = 'auto') {
  const splash = document.getElementById('splash-screen');
  const welcome = document.getElementById('welcome-screen');
  const shell = document.getElementById('app-shell');

  if (phase === 'splash') {
    splash?.classList.remove('hidden');
    welcome?.classList.add('hidden');
    shell?.classList.add('hidden');
    return;
  }
  const unlocked = isSessionUnlocked();
  splash?.classList.add('hidden');
  welcome?.classList.toggle('hidden', unlocked);
  shell?.classList.toggle('hidden', !unlocked);
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = saved ? saved === 'dark' : prefersDark;
  document.documentElement.classList.toggle('dark', isDark);
  syncThemeIcons(isDark);
}

function toggleTheme() {
  const isDark = document.documentElement.classList.toggle('dark');
  localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
  syncThemeIcons(isDark);
}

function syncThemeIcons(isDark) {
  document.querySelectorAll('.theme-icon-dark').forEach((el) => el.classList.toggle('hidden', !isDark));
  document.querySelectorAll('.theme-icon-light').forEach((el) => el.classList.toggle('hidden', isDark));
}

function switchTab(tabName) {
  const valid = ['beranda', 'transaksi', 'aset', 'statistik'].includes(tabName) ? tabName : 'beranda';
  state.activeTab = valid;

  document.querySelectorAll('[data-tab-panel]').forEach((panel) => {
    panel.classList.toggle('hidden', panel.dataset.tabPanel !== valid);
  });
  document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    const active = btn.dataset.navTab === valid;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-current', active ? 'page' : 'false');
  });

  if (isSessionUnlocked()) {
    if (valid === 'transaksi') {
      populateTransactionFilters();
      renderTransactions();
    } else if (valid === 'aset') {
      renderAssetsView();
    } else if (valid === 'statistik') {
      renderAnalytics();
    } else {
      renderDashboard();
    }
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderAll() {
  updateScreenGate('auto');
  if (!isSessionUnlocked()) return;
  renderDashboard();
  populateTransactionFilters();
  renderTransactions();
  renderAssetsView();
  if (state.activeTab === 'statistik') {
    renderAnalytics();
  }
}

async function handleRefreshRates({ force = false, silent = false } = {}) {
  const btn = document.getElementById('refresh-rates-btn');
  if (btn) btn.disabled = true;
  try {
    state.rates = await refreshMarketRates(state.rates, { force });
    if (isSessionUnlocked()) {
      renderDashboard();
      renderAssetsView();
    }
    if (!silent) {
      showToast(state.rates.fxLive || state.rates.goldLive ? 'Kurs pasar diperbarui.' : 'Gagal ambil kurs live, pakai cache/estimasi.', state.rates.fxLive || state.rates.goldLive ? 'success' : 'warning');
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}

function attachUserSession(user, preloadedProfile = null) {
  if (unsubscribeDb) {
    unsubscribeDb();
    unsubscribeDb = null;
  }
  state.currentUser = user;
  const uname = preloadedProfile?.name || user.displayName || emailToUsername(user.email);
  state.currentProfile = preloadedProfile || loadCachedProfile(user.uid, uname);

  const dateInput = document.getElementById('input-date');
  if (dateInput && !dateInput.value) dateInput.value = getToday();

  setTxTypeUI('expense');
  renderAll();
  switchTab(state.activeTab);

  unsubscribeDb = subscribeUserProfile(
    user.uid,
    (remoteVal) => {
      if (remoteVal) {
        state.currentProfile = normalizeProfile(remoteVal, user.uid, uname);
        saveCachedProfileLocal();
        renderAll();
      } else {
        writeFullProfile(user.uid, state.currentProfile).catch(() => {});
      }
      setSyncStatus('online');
    },
    () => {
      setSyncStatus('offline');
    }
  );
}

async function handleLogout() {
  if (unsubscribeDb) {
    unsubscribeDb();
    unsubscribeDb = null;
  }
  await logoutUser();
  state.currentUser = null;
  state.currentProfile = null;
  state.filters = { period: 'active', type: 'all', category: 'all', account: 'all', search: '' };
  document.getElementById('welcome-password-input').value = '';
  updateScreenGate('auto');
  setSyncStatus('ready');
  showToast('Akun dikunci.');
}

function handleNextEnvelope() {
  const data = getCurrentData();
  if (!data?.envelopes?.length) return;
  const idx = data.activeEnvelopeIndex;
  const lastIdx = data.envelopes.length - 1;
  const currentEnv = data.envelopes[idx];
  if (!currentEnv) return;

  if (idx >= lastIdx) {
    if (currentEnv.balance <= 0) {
      showToast(`Sudah di ${currentEnv.name} dan saldo Rp0.`, 'warning');
      return;
    }
    openConfirmModal(
      `Rollover Sisa ${currentEnv.name}?`,
      `Pindahkan sisa ${formatRupiah(currentEnv.balance)} ke Rollover?`,
      () => {
        data.rolloverBalance = Math.round((data.rolloverBalance || 0) + currentEnv.balance);
        currentEnv.balance = 0;
        currentEnv.status = 'completed';
        saveState(['envelopes', 'rolloverBalance']);
        renderAll();
        showToast(`Sisa ${currentEnv.name} masuk Rollover.`);
      }
    );
    return;
  }

  const nextEnv = data.envelopes[idx + 1];
  const leftover = Math.max(0, currentEnv.balance);
  const msg = leftover > 0
    ? `Sisa ${currentEnv.name} (${formatRupiah(leftover)}) masuk Rollover, lalu ${nextEnv.name} dibuka.`
    : `Tutup ${currentEnv.name} dan buka ${nextEnv.name}?`;

  openConfirmModal('Pindah Minggu Berikutnya?', msg, () => {
    if (leftover > 0) data.rolloverBalance = Math.round((data.rolloverBalance || 0) + leftover);
    currentEnv.balance = 0;
    currentEnv.status = 'completed';
    nextEnv.status = 'active';
    data.activeEnvelopeIndex = idx + 1;
    saveState(['envelopes', 'activeEnvelopeIndex', 'rolloverBalance']);
    renderAll();
    showToast(`${nextEnv.name} aktif.`);
  });
}

function handleDeleteWallet(walletId) {
  const data = getCurrentData();
  const wallet = data?.accounts?.[walletId];
  if (!wallet) return;
  if (Object.keys(data.accounts).length <= 1 && !data.envelopes?.length) {
    showToast('Minimal harus ada 1 wallet aktif.', 'warning');
    return;
  }
  openConfirmModal(
    `Hapus Wallet "${wallet.name}"?`,
    `Wallet "${wallet.name}" (saldo ${formatRupiah(wallet.balance)}) akan dihapus. Riwayat transaksi lama tetap aman.`,
    () => {
      delete data.accounts[walletId];
      saveState(['accounts']);
      renderAll();
      showToast(`Wallet "${wallet.name}" dihapus.`);
    },
    { okLabel: 'Hapus', danger: true }
  );
}

function handleDeleteTx(txId) {
  const data = getCurrentData();
  const tx = data?.transactions?.find((t) => t.id === txId);
  if (!tx) return;
  openConfirmModal(
    'Hapus Transaksi?',
    `Hapus "${tx.note}" (${formatRupiah(tx.amount)}) dan kembalikan saldonya?`,
    () => {
      const res = deleteTransaction(data, txId);
      if (!res.ok) {
        showToast(res.error, 'error');
        return false;
      }
      saveState(res.changedKeys);
      renderAll();
      showToast('Transaksi dihapus.', 'success', {
        duration: 5500,
        actionLabel: 'Undo',
        onAction: () => {
          if (restoreUndoSnapshot(res.undoSnapshot)) {
            renderAll();
            showToast('Transaksi dikembalikan.');
          }
        },
      });
      return true;
    },
    { okLabel: 'Hapus', danger: true }
  );
}

function handleImportFile(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file || !isSessionUnlocked()) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    let parsed;
    try {
      parsed = JSON.parse(e.target.result);
    } catch {
      showToast('File JSON tidak valid atau rusak.', 'error');
      return;
    }

    const check = validateImportPayload(parsed);
    if (!check.ok) {
      showToast(check.error, 'error');
      return;
    }

    const s = check.summary;
    openConfirmModal(
      'Pulihkan Backup JSON?',
      `Ini akan mengganti data aktif akun "${state.currentProfile.name}" dengan backup (${s.periodLabel}: ${s.walletCount} wallet, ${s.txCount} transaksi, ${s.archiveCount} arsip, ${s.assetCount} aset). Lanjutkan?`,
      () => {
        state.currentProfile = normalizeProfile(
          { ...check.rawProfile, name: state.currentProfile.name },
          state.currentUser.uid,
          state.currentProfile.name
        );
        saveState();
        hideModal('settings-modal');
        renderAll();
        showToast('Backup berhasil dipulihkan.');
      },
      { okLabel: 'Pulihkan', danger: true }
    );
  };
  reader.readAsText(file);
}

function bindEvents() {
  // Theme toggles
  document.getElementById('theme-toggle')?.addEventListener('click', toggleTheme);
  document.getElementById('welcome-theme-toggle')?.addEventListener('click', toggleTheme);

  // Auth: Login
  document.getElementById('welcome-login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const uname = document.getElementById('welcome-username-input').value.trim();
    const pw = document.getElementById('welcome-password-input').value;
    if (!uname || !pw) return;
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Memeriksa...';
    try {
      const user = await loginUser(uname, pw);
      document.getElementById('welcome-username-input').value = '';
      document.getElementById('welcome-password-input').value = '';
      showToast(`Selamat datang, ${user.displayName || uname}.`);
    } catch (err) {
      showToast(mapAuthError(err), 'error');
      document.getElementById('welcome-password-input').value = '';
      document.getElementById('welcome-password-input').focus();
    } finally {
      btn.disabled = false;
      btn.textContent = 'Masuk';
    }
  });

  // Auth: Register (bersih tanpa field legacy migrasi)
  document.getElementById('new-account-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('new-acc-name').value.trim();
    const bal = parseRupiahInput(document.getElementById('new-acc-balance').value) || 0;
    const pw = document.getElementById('new-acc-password').value;
    const includeCash = document.getElementById('new-acc-include-cash').checked;
    if (!name || pw.length < 6) {
      showToast('Username dan password (min. 6 karakter) wajib diisi.', 'error');
      return;
    }

    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Membuat...';
    state.isRegistering = true;

    try {
      const createdUser = await registerUser(name, pw);
      const freshProfile = {
        uid: createdUser.uid,
        name,
        data: getBlankCanvasState(bal, '', includeCash),
      };
      await writeFullProfile(createdUser.uid, freshProfile);
      state.isRegistering = false;
      attachUserSession(createdUser, freshProfile);
      hideModal('new-account-modal');
      showToast(`Akun "${name}" berhasil dibuat.`);
    } catch (err) {
      showToast(mapAuthError(err), 'error');
    } finally {
      state.isRegistering = false;
      btn.disabled = false;
      btn.textContent = 'Buat Akun';
    }
  });

  // Main Transaction Form (Expense / Income / Transfer + Split)
  document.getElementById('expense-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = getCurrentData();
    if (!data) return;

    const txType = document.getElementById('input-type').value;
    const accountKey = document.getElementById('input-account').value;
    const amount = parseRupiahInput(document.getElementById('input-amount').value);
    const date = document.getElementById('input-date').value || getToday();
    const note = document.getElementById('input-note').value.trim();

    if (txType === 'transfer') {
      const toKey = document.getElementById('transfer-to').value;
      const fee = parseRupiahInput(document.getElementById('transfer-fee').value) || 0;
      const res = addTransfer(data, { fromKey: accountKey, toKey, amount, fee, date, note });
      if (!res.ok) return showToast(res.error, 'error');
      saveState(res.changedKeys);
      document.getElementById('input-amount').value = '';
      document.getElementById('transfer-fee').value = '';
      document.getElementById('input-note').value = '';
      state.filters.period = 'active';
      renderAll();
      showToast(`Transfer ${formatRupiah(amount)} berhasil.`);
      return;
    }

    const category = document.getElementById('input-category').value;
    const splitChecked = document.getElementById('split-enabled')?.checked;
    const splitPayload = txType === 'expense' && splitChecked
      ? {
          accountKey: document.getElementById('split-account').value,
          amount: parseRupiahInput(document.getElementById('split-amount').value) || 0,
        }
      : null;

    const res = addExpenseOrIncome(data, {
      type: txType,
      accountKey,
      amount,
      date,
      note,
      category,
      split: splitPayload,
    });
    if (!res.ok) return showToast(res.error, 'error');

    saveState(res.changedKeys);
    document.getElementById('input-amount').value = '';
    document.getElementById('input-note').value = '';
    if (document.getElementById('split-enabled')) {
      document.getElementById('split-enabled').checked = false;
      document.getElementById('split-amount').value = '';
    }
    state.filters.period = 'active';
    renderAll();
    showToast(
      txType === 'income'
        ? `+${formatRupiah(amount)} dicatat.`
        : splitPayload
        ? `Split ${formatRupiah(amount)} dicatat di 2 sumber.`
        : `${formatRupiah(amount)} dicatat.`
    );
  });

  // Live helper anti-minus & split
  ['input-amount', 'transfer-fee', 'split-amount'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', updateBalanceHelperUI);
  });
  document.getElementById('input-account')?.addEventListener('change', () => {
    const txType = document.getElementById('input-type').value;
    const fromKey = document.getElementById('input-account').value;
    if (txType === 'transfer') {
      populateAccountSelect(document.getElementById('transfer-to'), {
        includeEnvelopes: true,
        includeRollover: true,
        excludeKey: fromKey,
        preserveValue: true,
      });
    }
    populateAccountSelect(document.getElementById('split-account'), {
      includeEnvelopes: true,
      includeRollover: true,
      excludeKey: fromKey,
      preserveValue: true,
    });
    updateBalanceHelperUI();
  });
  document.getElementById('split-account')?.addEventListener('change', updateBalanceHelperUI);
  document.getElementById('split-enabled')?.addEventListener('change', updateBalanceHelperUI);

  // Filters
  document.getElementById('filter-period')?.addEventListener('change', (e) => {
    state.filters.period = e.target.value;
    renderTransactions();
  });
  document.getElementById('filter-type')?.addEventListener('change', (e) => {
    state.filters.type = e.target.value;
    renderTransactions();
  });
  document.getElementById('filter-category')?.addEventListener('change', (e) => {
    state.filters.category = e.target.value;
    renderTransactions();
  });
  document.getElementById('filter-account')?.addEventListener('change', (e) => {
    state.filters.account = e.target.value;
    renderTransactions();
  });
  document.getElementById('search-note')?.addEventListener('input', (e) => {
    state.filters.search = e.target.value;
    renderTransactions();
  });
  document.getElementById('analytics-period')?.addEventListener('change', renderAnalytics);

  // Confirm modal
  document.getElementById('confirm-cancel')?.addEventListener('click', closeConfirmModal);
  document.getElementById('confirm-ok')?.addEventListener('click', runConfirmOk);

  // Wallet form
  document.getElementById('wallet-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = getCurrentData();
    if (!data) return;
    const editId = document.getElementById('wallet-edit-id').value;
    const name = document.getElementById('wallet-name').value.trim();
    const initial = Math.max(0, parseRupiahInput(document.getElementById('wallet-initial').value) || 0);
    const balance = parseRupiahInput(document.getElementById('wallet-balance').value);
    const color = document.getElementById('wallet-color').value;
    const syncTx = document.getElementById('wallet-sync-tx').checked;

    if (!name || Number.isNaN(balance)) return;
    if (data.settings?.preventNegative !== false && balance < 0) {
      return showToast('Saldo wallet tidak boleh minus (anti-minus aktif).', 'error');
    }

    const dup = Object.values(data.accounts).some(
      (a) => a.id !== editId && a.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (dup) return showToast('Nama wallet sudah digunakan.', 'error');

    if (editId && data.accounts[editId]) {
      const w = data.accounts[editId];
      const diff = balance - w.balance;
      w.name = name;
      w.initial = initial;
      w.balance = balance;
      w.color = color;
      const changed = ['accounts'];

      if (syncTx && diff !== 0) {
        const isInc = diff > 0;
        data.transactions.unshift({
          id: generateId('tx'),
          type: isInc ? 'income' : 'expense',
          accountKey: w.id,
          accountLabel: name,
          envelopeIndex: null,
          amount: Math.abs(diff),
          date: getToday(),
          note: `Penyesuaian saldo ${name} (${isInc ? '+' : '-'}${formatRupiah(Math.abs(diff))})`,
          category: 'penyesuaian',
          isBalanceSync: true,
          signedDelta: diff,
        });
        changed.push('transactions');
      }
      saveState(changed);
      hideModal('wallet-modal');
      renderAll();
      showToast(`Wallet "${name}" diperbarui.`);
      return;
    }

    const id = 'w_' + Date.now().toString(36);
    data.accounts[id] = { id, name, initial, balance, color };
    saveState(['accounts']);
    hideModal('wallet-modal');
    renderAll();
    showToast(`Wallet "${name}" ditambahkan.`);
  });

  // Envelope setup form
  document.getElementById('envelope-setup-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = getCurrentData();
    if (!data) return;
    const count = parseInt(document.getElementById('env-setup-count').value, 10);
    const amount = parseRupiahInput(document.getElementById('env-setup-amount').value);
    if (!count || count < 1 || count > 8 || !amount || amount < 100) return;

    data.activeEnvelopeIndex = 0;
    data.rolloverBalance = 0;
    data.envelopes = createCustomEnvelopes(count, amount);
    saveState(['envelopes', 'activeEnvelopeIndex', 'rolloverBalance']);
    hideModal('envelope-setup-modal');
    renderAll();
    showToast(`${count} amplop mingguan @${formatRupiah(amount)} aktif.`);
  });

  // Rollover transfer form
  document.getElementById('rollover-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = getCurrentData();
    if (!data) return;
    const targetAccountKey = document.getElementById('rollover-target').value;
    const amount = parseRupiahInput(document.getElementById('rollover-amount').value);
    const note = document.getElementById('rollover-note').value.trim();
    const res = transferRollover(data, { targetAccountKey, amount, note });
    if (!res.ok) return showToast(res.error, 'error');
    saveState(res.changedKeys);
    hideModal('rollover-modal');
    renderAll();
    showToast(`${formatRupiah(amount)} dipindahkan dari Rollover.`);
  });

  // New month form
  document.querySelectorAll('input[name="new-month-mode"]').forEach((r) => {
    r.addEventListener('change', toggleNewMonthModeUI);
  });
  document.getElementById('new-month-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!isSessionUnlocked()) return;
    const label = document.getElementById('new-month-label').value.trim();
    const mode = document.querySelector('input[name="new-month-mode"]:checked')?.value || 'same_rollover';
    const freshBalance = parseRupiahInput(document.getElementById('new-month-fresh-balance').value) || 0;
    const resetEnvelopes = document.getElementById('new-month-reset-env').checked;
    if (!label) return;

    startNewMonth(state.currentProfile, { label, mode, freshBalance, resetEnvelopes });
    saveState();
    hideModal('new-month-modal');
    state.filters.period = 'active';
    renderAll();
    showToast(`Periode "${label}" dimulai. Riwayat lama tersimpan di arsip.`);
  });

  // Edit transaction form
  document.getElementById('edit-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = getCurrentData();
    if (!data) return;
    const txId = document.getElementById('edit-id').value;
    const origType = e.target.dataset.originalType;
    const newType = origType || document.getElementById('edit-type').value;
    const res = editTransaction(data, txId, {
      type: newType,
      accountKey: document.getElementById('edit-account').value,
      toAccountKey: newType === 'transfer' ? document.getElementById('edit-to-account').value : null,
      transferFee: newType === 'transfer' ? (parseRupiahInput(document.getElementById('edit-fee').value) || 0) : 0,
      amount: parseRupiahInput(document.getElementById('edit-amount').value),
      date: document.getElementById('edit-date').value,
      note: document.getElementById('edit-note').value.trim(),
      category: newType === 'transfer' ? 'transfer' : document.getElementById('edit-category').value,
    });
    if (!res.ok) return showToast(res.error, 'error');
    saveState(res.changedKeys);
    hideModal('edit-modal');
    renderAll();
    showToast('Transaksi diperbarui.');
  });

  // Asset modal form
  document.getElementById('asset-code')?.addEventListener('change', (e) => {
    const spec = getAssetSpec(e.target.value);
    const nameInput = document.getElementById('asset-name');
    if (nameInput && !document.getElementById('asset-id').value) {
      nameInput.value = e.target.value === 'USD' ? 'bluValas USD' : spec.name;
    }
  });
  document.getElementById('asset-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = getCurrentData();
    if (!data) return;
    const mode = document.getElementById('asset-mode').value;
    const assetId = document.getElementById('asset-id').value || null;
    const code = document.getElementById('asset-code').value;
    const name = document.getElementById('asset-name').value.trim();
    const customRateIdr = parseRupiahInput(document.getElementById('asset-custom-rate').value) || 0;

    if (mode === 'edit') {
      const asset = (data.assets || []).find((a) => a.id === assetId);
      if (!asset) return;
      if (name) asset.name = name;
      asset.customRateIdr = Math.max(0, customRateIdr);
      asset.updatedAt = Date.now();
      saveState(['assets']);
      hideModal('asset-modal');
      renderAll();
      showToast('Kurs & nama aset diperbarui.');
      return;
    }

    const quantity = parseDecimalInput(document.getElementById('asset-qty').value);
    const totalIdr = parseRupiahInput(document.getElementById('asset-total-idr').value) || 0;
    const walletKey = document.getElementById('asset-wallet').value;
    const note = document.getElementById('asset-note').value.trim();

    if (mode === 'sell') {
      const res = sellAsset(data, { assetId, walletKey, quantity, totalIdr, date: getToday(), note });
      if (!res.ok) return showToast(res.error, 'error');
      saveState(res.changedKeys);
      hideModal('asset-modal');
      renderAll();
      showToast(`Penjualan aset dicatat (+${formatRupiah(totalIdr)}).`);
      return;
    }

    const res = buyOrRecordAsset(data, {
      existingOnly: mode === 'record',
      walletKey: mode === 'buy' ? walletKey : null,
      assetId,
      code,
      name,
      quantity,
      totalIdr,
      customRateIdr,
      date: getToday(),
      note,
    });
    if (!res.ok) return showToast(res.error, 'error');
    saveState(res.changedKeys);
    hideModal('asset-modal');
    renderAll();
    showToast(mode === 'record' ? 'Aset berhasil dicatat.' : 'Pembelian aset berhasil dicatat.');
  });

  // Preset manager form
  document.getElementById('preset-type')?.addEventListener('change', (e) => {
    populatePresetCategoryByType(e.target.value);
  });
  document.getElementById('preset-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = getCurrentData();
    if (!data) return;
    const type = document.getElementById('preset-type').value === 'income' ? 'income' : 'expense';
    const label = document.getElementById('preset-label').value.trim();
    const accountKey = document.getElementById('preset-account').value;
    const amount = parseRupiahInput(document.getElementById('preset-amount').value);
    const category = document.getElementById('preset-category').value;
    const note = document.getElementById('preset-note').value.trim() || label;
    if (!label || !amount || amount <= 0) return;

    if (!Array.isArray(data.presets)) data.presets = [];
    data.presets.push({ id: generateId('pre'), label, type, accountKey, amount, note, category });
    saveState(['presets']);
    renderPresetModalList();
    renderDashboard();
    document.getElementById('preset-label').value = '';
    document.getElementById('preset-amount').value = '';
    document.getElementById('preset-note').value = '';
    showToast(`Preset "${label}" ditambahkan.`);
  });

  // Headline config form
  document.getElementById('headline-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = getCurrentData();
    if (!data) return;
    const main = document.getElementById('headline-main').value;
    const slots = [0, 1, 2].map((i) => document.getElementById(`headline-slot-${i}`).value);
    data.settings = {
      ...(data.settings || {}),
      headline: { main, slots },
    };
    saveState(['settings']);
    hideModal('headline-modal');
    renderDashboard();
    showToast('Tampilan headline diperbarui.');
  });

  // Settings form
  document.getElementById('settings-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = getCurrentData();
    if (!data) return;
    const day = Math.max(1, Math.min(28, parseInt(document.getElementById('settings-cycle-day').value, 10) || 1));
    const budget = Math.max(0, parseRupiahInput(document.getElementById('settings-budget').value) || 0);
    const preventNegative = document.getElementById('settings-prevent-neg').checked;
    data.settings = {
      ...(data.settings || {}),
      preventNegative,
      cycleStartDay: day,
      monthlyBudget: budget,
    };
    saveState(['settings']);
    renderAll();
    showToast('Pengaturan disimpan.');
  });

  // Change password form
  document.getElementById('password-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const oldPw = document.getElementById('old-password-input').value;
    const newPw = document.getElementById('password-input').value;
    if (newPw.length < 6) return showToast('Password minimal 6 karakter.', 'error');
    try {
      await changeUserPassword(state.currentUser, oldPw, newPw);
      hideModal('password-modal');
      showToast('Password berhasil diperbarui.');
    } catch (err) {
      showToast(mapAuthError(err), 'error');
    }
  });

  // Import JSON
  document.getElementById('import-file')?.addEventListener('change', handleImportFile);

  // Global Click Delegation
  document.addEventListener('click', async (e) => {
    // Tutup modal saat klik backdrop
    if (e.target.classList.contains('modal-backdrop')) {
      hideModal(e.target.id);
      return;
    }

    const closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) {
      hideModal(closeBtn.dataset.closeModal);
      if (!closeBtn.dataset.action) return;
    }

    const navBtn = e.target.closest('[data-nav-tab]');
    if (navBtn) {
      switchTab(navBtn.dataset.navTab);
      return;
    }

    const txTabBtn = e.target.closest('[data-tx-tab]');
    if (txTabBtn) {
      setTxTypeUI(txTabBtn.dataset.txTab);
      return;
    }

    const editTabBtn = e.target.closest('[data-edit-tab]');
    if (editTabBtn) {
      setEditTxTypeUI(editTabBtn.dataset.editTab, true);
      return;
    }

    const assetModeBtn = e.target.closest('[data-asset-mode-btn]');
    if (assetModeBtn) {
      openAssetModal({ mode: assetModeBtn.dataset.assetModeBtn });
      return;
    }

    const presetBtn = e.target.closest('[data-apply-preset]');
    if (presetBtn) {
      const data = getCurrentData();
      const preset = data?.presets?.find((p) => p.id === presetBtn.dataset.applyPreset);
      if (!preset) return;
      setTxTypeUI(preset.type);
      const accSel = document.getElementById('input-account');
      if (accSel && preset.accountKey && [...accSel.options].some((o) => o.value === preset.accountKey)) {
        accSel.value = preset.accountKey;
      }
      const catSel = document.getElementById('input-category');
      if (catSel && preset.category && [...catSel.options].some((o) => o.value === preset.category)) {
        catSel.value = preset.category;
      }
      document.getElementById('input-amount').value = formatDotNumber(preset.amount);
      document.getElementById('input-note').value = preset.note;
      updateBalanceHelperUI();
      document.getElementById('input-amount').focus();
      return;
    }

    const quickAmtBtn = e.target.closest('[data-quick-amt]');
    if (quickAmtBtn) {
      document.getElementById('input-amount').value = formatDotNumber(quickAmtBtn.dataset.quickAmt);
      updateBalanceHelperUI();
      document.getElementById('input-note').focus();
      return;
    }

    const catFilterEl = e.target.closest('[data-filter-category]');
    if (catFilterEl) {
      state.filters.category = catFilterEl.dataset.filterCategory;
      state.filters.type = 'expense';
      switchTab('transaksi');
      return;
    }

    const actBtn = e.target.closest('[data-action]');
    if (!actBtn) return;
    const action = actBtn.dataset.action;

    switch (action) {
      case 'open-register': openRegisterModal(); break;
      case 'open-headline-config': openHeadlineModal(actBtn.dataset.headlineSlot ?? null); break;
      case 'reset-headline-config': {
        const data = getCurrentData();
        if (!data) return;
        data.settings = { ...(data.settings || {}), headline: null };
        saveState(['settings']);
        hideModal('headline-modal');
        renderDashboard();
        showToast('Headline dikembalikan ke default.');
        break;
      }
      case 'open-settings': openSettingsModal(); break;
      case 'open-new-month': openNewMonthModal(); break;
      case 'open-wallet': openWalletModal(); break;
      case 'edit-wallet': openWalletModal(actBtn.dataset.walletId); break;
      case 'delete-wallet': handleDeleteWallet(actBtn.dataset.walletId); break;
      case 'quick-add-cash': {
        const data = getCurrentData();
        const res = ensureCashWallet(data);
        if (!res.ok) return showToast(res.error, 'warning');
        saveState(['accounts']);
        renderAll();
        showToast('Wallet "Dompet Fisik" berhasil dibuat!');
        break;
      }
      case 'open-envelopes': openEnvelopeSetupModal(); break;
      case 'delete-envelopes': {
        const data = getCurrentData();
        openConfirmModal(
          'Hapus Amplop Mingguan?',
          'Seluruh amplop mingguan dan saldo Rollover akan dihapus. Riwayat transaksi lama tetap tersimpan.',
          () => {
            data.envelopes = [];
            data.activeEnvelopeIndex = 0;
            data.rolloverBalance = 0;
            saveState(['envelopes', 'activeEnvelopeIndex', 'rolloverBalance']);
            renderAll();
            showToast('Amplop mingguan dihapus.');
          },
          { okLabel: 'Hapus', danger: true }
        );
        break;
      }
      case 'next-envelope': handleNextEnvelope(); break;
      case 'open-rollover-transfer': {
        const data = getCurrentData();
        if (!data?.rolloverBalance || data.rolloverBalance <= 0) {
          return showToast('Saldo Rollover masih Rp0.', 'warning');
        }
        openRolloverTransferModal();
        break;
      }
      case 'edit-tx': openEditTxModal(actBtn.dataset.txId); break;
      case 'delete-tx': handleDeleteTx(actBtn.dataset.txId); break;
      case 'delete-archive': {
        const data = getCurrentData();
        const arc = data?.archives?.find((a) => a.id === state.filters.period);
        if (!arc) return;
        openConfirmModal(
          `Hapus Arsip "${arc.label}"?`,
          `Seluruh ${arc.transactions.length} transaksi periode "${arc.label}" akan dihapus permanen.`,
          () => {
            data.archives = data.archives.filter((a) => a.id !== arc.id);
            state.filters.period = 'active';
            saveState(['archives']);
            renderAll();
            showToast(`Arsip "${arc.label}" dihapus.`);
          },
          { okLabel: 'Hapus', danger: true }
        );
        break;
      }
      case 'use-remaining': {
        const rem = Number(actBtn.dataset.remaining) || 0;
        document.getElementById('input-amount').value = formatDotNumber(rem);
        updateBalanceHelperUI();
        break;
      }
      case 'enable-split': {
        const shortage = Number(actBtn.dataset.shortage) || 0;
        const chk = document.getElementById('split-enabled');
        if (chk) chk.checked = true;
        const primaryKey = document.getElementById('input-account').value;
        populateAccountSelect(document.getElementById('split-account'), {
          includeEnvelopes: true,
          includeRollover: true,
          excludeKey: primaryKey,
          preserveValue: false,
        });
        document.getElementById('split-amount').value = formatDotNumber(shortage);
        updateBalanceHelperUI();
        break;
      }
      case 'open-presets': openPresetModal(); break;
      case 'delete-preset': {
        const data = getCurrentData();
        if (!data) return;
        data.presets = (data.presets || []).filter((p) => p.id !== actBtn.dataset.presetId);
        saveState(['presets']);
        renderPresetModalList();
        renderDashboard();
        showToast('Preset dihapus.');
        break;
      }
      case 'open-new-asset': openAssetModal({ mode: actBtn.dataset.mode || 'record' }); break;
      case 'buy-more-asset': openAssetModal({ mode: 'buy', assetId: actBtn.dataset.assetId }); break;
      case 'sell-asset': openAssetModal({ mode: 'sell', assetId: actBtn.dataset.assetId }); break;
      case 'edit-asset': openAssetModal({ mode: 'edit', assetId: actBtn.dataset.assetId }); break;
      case 'delete-asset': {
        const data = getCurrentData();
        const asset = data?.assets?.find((a) => a.id === actBtn.dataset.assetId);
        if (!asset) return;
        openConfirmModal(
          `Hapus Aset "${asset.name}"?`,
          `Catatan aset ini akan dihapus dari portofolio (saldo wallet tidak berubah).`,
          () => {
            data.assets = data.assets.filter((a) => a.id !== asset.id);
            saveState(['assets']);
            renderAll();
            showToast(`Aset "${asset.name}" dihapus.`);
          },
          { okLabel: 'Hapus', danger: true }
        );
        break;
      }
      case 'refresh-rates': handleRefreshRates({ force: true }); break;
      case 'export-json':
        if (isSessionUnlocked()) {
          exportProfileJson(state.currentProfile);
          showToast('Backup JSON diunduh.');
        }
        break;
      case 'export-excel': {
        if (!isSessionUnlocked()) return;
        showToast('Menyiapkan file Excel...');
        const summary = computeFinancialSummary(getCurrentData(), state.rates);
        const res = await exportProfileExcel(
          state.currentProfile,
          summary,
          (a) => getAssetValuation(a, state.rates)
        );
        showToast(res.format === 'xlsx' ? 'File Excel (.xlsx) diunduh.' : 'Offline: file CSV (.csv) diunduh.');
        break;
      }
      case 'open-password': openPasswordModal(); break;
      case 'logout': handleLogout(); break;
      case 'delete-account': {
        const name = state.currentProfile?.name || 'User';
        openConfirmModal(
          `Hapus Akun "${name}"?`,
          `Seluruh data, transaksi, arsip, aset, dan login akun "${name}" akan dihapus permanen. Masukkan password untuk konfirmasi.`,
          async (pw) => {
            if (!pw) {
              showToast('Password wajib diisi.', 'error');
              return false;
            }
            const uid = state.currentUser.uid;
            try {
              await deleteUserAccount(state.currentUser, pw);
              localStorage.removeItem(STORAGE_PREFIX + uid);
              hideModal('settings-modal');
              showToast(`Akun "${name}" dihapus.`);
              return true;
            } catch (err) {
              showToast(mapAuthError(err), 'error');
              return false;
            }
          },
          { requirePassword: true, okLabel: 'Hapus Permanen', danger: true }
        );
        break;
      }
      case 'fab-quick-add':
        switchTab('beranda');
        setTimeout(() => {
          document.getElementById('quick-entry-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          document.getElementById('input-amount')?.focus();
        }, 120);
        break;
    }
  });

  // Esc tutup modal paling atas
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeTopOpenModal();
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

window.addEventListener('DOMContentLoaded', () => {
  initTheme();
  updateScreenGate('splash');

  [
    'input-amount',
    'transfer-fee',
    'split-amount',
    'edit-amount',
    'edit-fee',
    'new-acc-balance',
    'env-setup-amount',
    'wallet-initial',
    'wallet-balance',
    'rollover-amount',
    'new-month-fresh-balance',
    'asset-total-idr',
    'asset-custom-rate',
    'preset-amount',
    'settings-budget',
  ].forEach((id) => attachAutoDotFormat(id));

  document.getElementById('input-date').value = getToday();
  bindEvents();
  registerServiceWorker();
  handleRefreshRates({ force: false, silent: true });

  subscribeAuth((user) => {
    if (state.isRegistering) return;
    if (!user) {
      if (unsubscribeDb) {
        unsubscribeDb();
        unsubscribeDb = null;
      }
      state.currentUser = null;
      state.currentProfile = null;
      updateScreenGate('auto');
      setSyncStatus('ready');
      return;
    }
    attachUserSession(user);
  });
});
