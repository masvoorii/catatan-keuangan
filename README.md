# Catatan Keuangan v2

Aplikasi web pencatat keuangan pribadi & pasangan (**zero-build static ES modules + PWA**), siap langsung di-deploy ke **GitHub Pages** (`https://masvoorii.github.io/catatan-keuangan/`).

## Fitur Utama
- **100% Kompatibel Data Lama**: Tetap memakai Firebase Auth & Realtime Database path `masvoorii_pk/users/{uid}`. Data akun lama (termasuk akun pacar) tidak terhapus dan tetap terbaca utuh.
- **Anti-Minus & Split Pembayaran**: Pengeluaran, transfer, dan beli aset diblokir jika melebihi saldo sumber. Tersedia tombol **Pakai Sisa** dan **Split 2 Sumber** untuk mencatat pembayaran gabungan dalam 1 langkah.
- **Dompet Fisik & Rollover Fleksibel**: Tambah wallet **Dompet Fisik** sekali klik. Saldo Rollover bisa dipindahkan sebagian/penuh ke wallet mana pun dan tercatat rapi di riwayat mutasi.
- **Transfer Antar Wallet**: Tidak lagi menggandakan angka Pemasukan & Pengeluaran.
- **Portofolio Valas & Emas**: Catat kepemilikan seperti **bluValas USD** atau emas (gram), pantau kurs pasar live gratis, dan sesuaikan dengan **Kurs Custom bluValas** agar cocok dengan e-Rate blu by BCA.
- **Kategori, Grafik & Statistik**: Auto-kategorisasi non-destruktif untuk transaksi lama, grafik donut kategori, bar pengeluaran harian, top 5 pengeluaran terbesar, dan perbandingan antar periode arsip.
- **Siklus Gajian & Preset Cepat**: Atur tanggal mulai siklus (misal tanggal 24) untuk hitung mundur & rekomendasi batas aman jajan per hari, plus kelola tombol preset pribadi.
- **Export Excel (`.xlsx`) & Backup JSON**: Multi-sheet Excel (dengan fallback otomatis CSV UTF-8 saat offline) dan restore JSON dengan validasi + konfirmasi.
- **Mobile-First & PWA**: Bottom navigation bar, FAB `+`, dark mode otomatis, undo toast saat hapus transaksi, dan bisa *Add to Home Screen* di HP.

## Cara Push ke GitHub Pages
1. Backup dulu data dari aplikasi lama via tombol **Export** (opsional untuk jaga-jaga).
2. Salin seluruh isi folder ini ke dalam repo lokal `catatan-keuangan` (menggantikan `index.html` dan `app.js` lama, atau hapus `app.js` lama di root karena sekarang ada di `./js/app.js`).
3. Jalankan:
   ```bash
   git add .
   git commit -m "Upgrade Catatan Keuangan v2 (modular PWA, anti-minus, valas, statistik)"
   git push origin main
   ```
4. Tunggu ~1 menit sampai GitHub Pages selesai deploy.

## Rekomendasi Firebase Realtime Database Rules
Pastikan rule di Firebase Console membatasi akses hanya ke pemilik akun masing-masing (`auth.uid === $uid`) dan menutup/menghapus node migrasi lama `masvoorii_pk/profiles`:

```json
{
  "rules": {
    "masvoorii_pk": {
      "users": {
        "$uid": {
          ".read": "auth != null && auth.uid === $uid",
          ".write": "auth != null && auth.uid === $uid"
        }
      },
      "profiles": {
        ".read": false,
        ".write": false
      }
    }
  }
}
```

> Catatan: Karena fitur kurs bluValas resmi BCA tidak menyediakan API publik CORS-friendly untuk browser statis, aplikasi mengambil kurs pasar live dari API publik gratis (`open.er-api.com` dan `currency-api`) lalu menyediakan kolom **Kurs Custom bluValas** di setiap aset agar angkanya bisa disamakan persis dengan aplikasi blu by BCA.
