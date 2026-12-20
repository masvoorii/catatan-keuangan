// Modul Firebase Auth & Realtime Database (SDK 10.12.2 ESM)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getDatabase,
  ref,
  set,
  update,
  remove,
  onValue,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updatePassword,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { FIREBASE_CONFIG, DB_ROOT } from './config.js';

const app = initializeApp(FIREBASE_CONFIG);
export const db = getDatabase(app);
export const auth = getAuth(app);

// Mapping username -> internal email agar akun lama tetap bisa login username-only
export function usernameToEmail(uname) {
  const clean = String(uname || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  return clean ? `${clean}@masvoorii-pk.local` : '';
}

export function emailToUsername(email) {
  return String(email || '').split('@')[0] || 'User';
}

export function mapAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Username atau password salah.';
  }
  if (code === 'auth/email-already-in-use') return 'Username sudah dipakai.';
  if (code === 'auth/weak-password') return 'Password minimal 6 karakter.';
  if (code === 'auth/too-many-requests') return 'Terlalu banyak percobaan. Coba lagi nanti.';
  if (code === 'auth/network-request-failed') return 'Koneksi internet bermasalah.';
  if (code === 'auth/requires-recent-login') return 'Sesi login terlalu lama. Silakan keluar lalu masuk kembali.';
  return err?.message || 'Gagal autentikasi.';
}

// Hapus semua properti bernilai undefined agar Firebase RTDB tidak menolak write
export function stripUndefined(value) {
  if (value === undefined) return null;
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => (item === undefined ? null : stripUndefined(item)));
  }
  const out = {};
  Object.entries(value).forEach(([key, val]) => {
    if (val !== undefined) {
      out[key] = stripUndefined(val);
    }
  });
  return out;
}

export function getUserRef(uid) {
  return ref(db, `${DB_ROOT}/${uid}`);
}

export function subscribeAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

export function subscribeUserProfile(uid, onData, onError) {
  return onValue(getUserRef(uid), (snapshot) => {
    onData(snapshot.val());
  }, (err) => {
    if (onError) onError(err);
  });
}

export async function loginUser(username, password) {
  const email = usernameToEmail(username);
  if (!email) throw new Error('Username tidak valid.');
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function registerUser(username, password) {
  const email = usernameToEmail(username);
  if (!email) throw new Error('Username tidak valid.');
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function logoutUser() {
  await signOut(auth).catch(() => {});
}

export async function changeUserPassword(user, oldPassword, newPassword) {
  const cred = EmailAuthProvider.credential(user.email, oldPassword);
  await reauthenticateWithCredential(user, cred);
  await updatePassword(user, newPassword);
}

export async function deleteUserAccount(user, password) {
  const cred = EmailAuthProvider.credential(user.email, password);
  await reauthenticateWithCredential(user, cred);
  await remove(getUserRef(user.uid));
  await deleteUser(user);
}

export async function writeFullProfile(uid, profile) {
  return set(getUserRef(uid), stripUndefined(profile));
}

// Patch sebagian node di bawah /users/{uid}/data agar tidak menulis ulang seluruh arsip tiap transaksi
export async function patchProfileData(uid, dataPatch) {
  const clean = stripUndefined(dataPatch);
  const updates = {};
  Object.entries(clean).forEach(([key, val]) => {
    updates[`data/${key}`] = val;
  });
  return update(getUserRef(uid), updates);
}

export async function removeUserProfile(uid) {
  return remove(getUserRef(uid));
}
