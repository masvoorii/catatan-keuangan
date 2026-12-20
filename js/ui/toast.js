// Toast notifications dengan dukungan tombol aksi (misal Undo)
import { escapeHtml } from '../utils.js';

export function showToast(message, type = 'success', options = {}) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const { actionLabel = '', onAction = null, duration = 3400 } = options;
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

  const textSpan = document.createElement('span');
  textSpan.className = 'toast-msg';
  textSpan.innerHTML = escapeHtml(message);
  toast.appendChild(textSpan);

  const actions = document.createElement('div');
  actions.className = 'toast-actions';

  if (actionLabel && typeof onAction === 'function') {
    const actBtn = document.createElement('button');
    actBtn.type = 'button';
    actBtn.className = 'toast-action-btn';
    actBtn.textContent = actionLabel;
    actBtn.addEventListener('click', () => {
      onAction();
      toast.remove();
    });
    actions.appendChild(actBtn);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'toast-close';
  closeBtn.setAttribute('aria-label', 'Tutup');
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', () => toast.remove());
  actions.appendChild(closeBtn);

  toast.appendChild(actions);
  container.appendChild(toast);

  const timer = setTimeout(() => {
    toast.classList.add('toast-out');
    setTimeout(() => toast.remove(), 220);
  }, duration);

  toast.addEventListener('mouseenter', () => clearTimeout(timer), { once: true });
}
