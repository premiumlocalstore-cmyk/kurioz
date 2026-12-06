# Daftar Revisi Kurioz (hasil UAT 5 Des 2026)

Tolong kerjakan revisi di bawah ini satu per satu. Jangan ubah fitur, desain, atau teks lain di luar yang disebutkan. Setiap poin punya "Selesai kalau" sebagai patokan pengecekan.

---

## PRIORITAS 1 — Wajib sebelum tayang

### R1. Label pilihan jawaban terpotong di tengah kalimat
**Masalah:** Banyak label opsi polling terpotong, misalnya "Tetap mati, cukup pakai", "Pisah ke rekening atau", "Langsung beliin emas /". Penyebabnya fungsi `sanitizeOptionLabelMax28` di `src/admin-server/debatePollStore.ts` (konstanta `MAX_OPTION_LABEL_CHARS = 28`). Fungsi ini memotong label ke 28 karakter setiap kali data polling dimuat (`normalizeLoadedCard`) dan disimpan, jadi teksnya sudah rusak permanen di data.

**Yang perlu dilakukan:**
1. Jangan potong label secara diam-diam. Naikkan batasnya (misalnya 40 karakter) dan jadikan batas itu validasi di form admin/AI generator, bukan pemotongan otomatis saat data dimuat.
2. Pulihkan label yang sudah terpotong di data polling dengan teks lengkap berikut:

| Polling | Label sekarang (rusak) | Label yang benar |
|---|---|---|
| Biar tabungan aman dari jajan (k33) | Pisah ke rekening atau | Pisah ke rekening atau kantong khusus |
| Biar tabungan aman dari jajan (k33) | Langsung beliin emas / | Langsung beliin emas / investasi |
| Pemasukan terakhir (k34) | Sudah pindah ke | Sudah pindah ke rekening/kantong khusus |
| Pemasukan terakhir (k34) | Sudah jadi emas / produk | Sudah jadi emas / produk investasi |
| Pemasukan terakhir (k34) | Habis kepakai / belum | Habis kepakai / belum sempat nyisihin |
| Beli baju baru (k37) | Model yang lagi tren dan | Model yang lagi tren dan stylish |
| Baju terakhir yang kamu beli (k38) | Pakaian polos / dasar yang | Pakaian polos / dasar yang awet |
| Baju terakhir yang kamu beli (k38) | Pakaian model kekinian / | Pakaian model kekinian / lagi tren |
| Baju terakhir yang kamu beli (k38) | Lupa / sudah lama nggak | Lupa / sudah lama nggak beli baju |
| Meja kerja di rumah (k26) | Rapi, cuma ada barang yang | Rapi, cuma ada barang yang dipakai |
| Meja kerja di rumah (k26) | Penuh barang, tapi tahu | Penuh barang, tapi tahu letaknya |
| Packing liburan (k36) | Ngebut malam sebelum | Ngebut malam sebelum berangkat |
| Baterai HP tinggal 20% (k39) | Langsung cas pas menyentuh | Langsung cas pas menyentuh 20% |
| Aplikasi minta update (k40) | Biarin aja selama masih | Biarin aja selama masih bisa dibuka |
| Belanja online: gratis ongkir atau diskon (k31) | Sama aja, yang penting | Sama aja, yang penting totalnya turun |
| Checkout terakhir (k32) | Nggak pakai voucher sama | Nggak pakai voucher sama sekali |

3. Empat polling berikut dibuat lewat admin/AI, jadi teks aslinya tidak ada di file seed. Ambil dari data asli kalau masih ada. Kalau tidak ada, tulis ulang jadi kalimat utuh yang singkat:
   - **Kamera saat rapat online?** — "Tetap mati, cukup pakai…"
   - **Gorengan terakhir di meja?** — "Tanya dulu, "Masih ada…", "Tunggu sampai ada yang…", "Relakan, walau sebenarnya…"
   - **Seberapa penting barang tiba besok?** — "Belum bisa memilih tanpa…"
   - **Ongkir cepat terakhir kali dipakai kapan?** — "0 kali, meski sempat…"

**Selesai kalau:** Tidak ada satu pun label opsi di 45 polling yang berakhir menggantung (diakhiri "/", "dan", "atau", "yang", "ke", tanda kutip terbuka, dsb.), dan label tetap utuh setelah server di-restart.

---

### R2. Gambar cover rusak di 5 polling
**Masalah:** File cover berikut tidak ada di server. URL-nya mengembalikan halaman HTML, bukan gambar, sehingga kartu hanya menampilkan ikon abu-abu.

| Polling | URL cover |
|---|---|
| Kamera saat rapat online? | /uploads/poll-covers/cover-1795874237500-f5eb159b.webp |
| Gorengan terakhir di meja? | /uploads/poll-covers/cover-1795873138072-9372cffe.webp |
| Sambal di piring? | /uploads/poll-covers/cover-1795873246339-74742153.webp |
| Seberapa penting barang tiba besok? | /uploads/poll-covers/cover-1795873435094-a294b4a6.webp |
| Ongkir cepat terakhir kali dipakai kapan? | /uploads/poll-covers/cover-1795874014373-01d30126.webp |

**Yang perlu dilakukan:**
1. Buat ulang atau upload ulang cover kelima polling tersebut.
2. Cari tahu kenapa file hilang. Kemungkinan folder `/uploads` tidak permanen dan hilang saat deploy ulang. Pindahkan penyimpanan upload ke tempat permanen (misalnya Cloud Storage/Firebase Storage), supaya cover tidak hilang lagi di deploy berikutnya.
3. Untuk URL di bawah `/uploads/` yang filenya tidak ada, kembalikan status 404, jangan halaman HTML.

**Selesai kalau:** Kelima cover tampil sebagai foto, dan setelah deploy ulang semua cover masih ada.

---

### R3. Link sumber "Kompas.com" adalah link sementara Google AI
**Masalah:** Polling "Seberapa penting barang tiba besok?" dan "Ongkir cepat terakhir kali dipakai kapan?" punya sumber berlabel "Kompas.com". Tapi link-nya `https://vertexaisearch.cloud.google.com/grounding-api-redirect/...`, yaitu link pengalihan sementara dari Gemini grounding yang akan mati. Link ini tampil di hampir semua halaman karena ikut tampil di feed.

**Yang perlu dilakukan:**
1. Ganti kedua link itu dengan URL artikel Kompas.com yang asli, atau hapus link-nya kalau artikel aslinya tidak ketemu.
2. Di pipeline AI (`src/admin-server/debateAiService.ts` / `aiPipeline.ts`), jangan simpan URL dari domain `vertexaisearch.cloud.google.com`. Resolve dulu ke URL tujuan, atau kosongkan.
3. Polling lain menampilkan sumber (Jakpat, Katadata, OJK & BPS, GoodStats) tanpa link. Tambahkan URL asli kalau ada.

**Selesai kalau:** Tidak ada lagi link `vertexaisearch.cloud.google.com` di seluruh situs.

---

### R4. Slide "alasan tiap tim" macet setengah jalan
**Masalah:** Saat menekan panah "Slide berikutnya" di kartu polling (tampilan HP), slide kadang berhenti di tengah. Separuh slide lama dan separuh slide baru tampil bersamaan, dan teks terpotong di pinggir kiri/kanan. Ini terjadi di emulasi iPhone 13 dan Pixel 7. Contoh: polling "Nonton serial baru" dan "Kerja butuh fokus".

**Yang perlu dilakukan:** Perbaiki carousel slide di kartu polling (`src/components/paham/DebatePollCard.tsx`) supaya selalu berhenti pas di satu slide penuh setelah panah ditekan atau slide digeser.

**Selesai kalau:** Di HP, menekan panah berkali-kali selalu menampilkan tepat satu slide utuh, tanpa teks terpotong.

---

## PRIORITAS 2 — Sebaiknya diperbaiki

### R5. Poin, streak, dan target harian tidak bertambah
**Masalah:** Setelah menjawab 4 polling tanpa login, Profil menampilkan "4 polling dijawab", tapi juga "0 poin", "0 hari streak", dan "Target hari ini 0 dari 3 polling". Angka-angka ini saling bertentangan.

**Yang perlu dilakukan:** Pastikan target harian dan streak ikut bertambah setiap kali vote berhasil. Kalau poin memang hanya untuk pengguna yang login Google, tulis keterangan itu dengan jelas di Profil dan di sidebar desktop.

**Selesai kalau:** Setelah 3 vote, "Target hari ini" menunjukkan 3 dari 3, dan streak menjadi 1 hari.

---

### R6. Halaman yang tidak ada menampilkan beranda (soft 404)
**Masalah:** Alamat ngawur seperti `/halaman-tidak-ada` menampilkan beranda dengan status 200.

**Yang perlu dilakukan:** Di `server.ts`, rute fallback `app.get('*')` mengirim `index.html` untuk semua alamat. Untuk path yang tidak dikenal, kirim status 404. Di sisi aplikasi, tampilkan halaman "Halaman tidak ditemukan" dengan tombol kembali ke Beranda, mirip halaman "Polling tidak ditemukan" yang sudah ada. Path yang valid tetap jalan normal: `/`, `/jelajah`, `/trending`, `/tersimpan`, `/profil`, `/kategori/*`, `/poll/*`, `/berita/*`, halaman info, dan `/admin`.

**Selesai kalau:** `/halaman-tidak-ada` mengembalikan status 404 dan menampilkan pesan yang jelas.

---

### R7. robots.txt tidak ada
**Masalah:** `https://kurioz.ai.studio/robots.txt` mengembalikan halaman beranda.

**Yang perlu dilakukan:** Tambahkan rute `/robots.txt` (teks biasa) berisi:
```
User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/
Sitemap: https://kurioz.ai.studio/sitemap.xml
```

**Selesai kalau:** `/robots.txt` tampil sebagai teks di atas dengan tipe `text/plain`.

---

### R8. Header halaman admin bertumpuk di HP
**Masalah:** Di `/admin` versi HP, tulisan "Ruang Redaksi" dan "Kembali ke Aplikasi Pembaca" saling menimpa (`src/components/admin/AdminLoginPage.tsx`).

**Yang perlu dilakukan:** Di layar kecil, sembunyikan teks "Ruang Redaksi", atau ubah tombol kembali jadi ikon panah saja.

**Selesai kalau:** Di lebar layar 390px, header admin terbaca rapi tanpa teks bertumpuk.

---

### R9. Email kontak memakai dua domain berbeda
**Masalah:** Situs memakai halo@kurioz.id dan privasi@kurioz.id, tapi juga brand@kurioz.co.id.

**Yang perlu dilakukan:** Seragamkan ke satu domain yang memang aktif, di halaman Tentang, Untuk Brand, Pedoman, Privasi, Ketentuan, Bantuan, dan di pengaturan `BRAND_CONTACT_EMAIL`.

**Selesai kalau:** Semua email kontak di situs memakai domain yang sama.

---

### R10. Kategori "Uang" dan "Keuangan" tumpang tindih
**Masalah:** Ada dua kategori dengan arti mirip. Kategori "Brand" juga membingungkan untuk pembaca, karena isinya polling soal baju dan sabun.

**Yang perlu dilakukan:** Gabungkan "Uang" dan "Keuangan" jadi satu kategori. Ganti nama "Brand" jadi sesuatu yang lebih jelas untuk pembaca, misalnya "Gaya Hidup" atau "Produk". Perbarui juga daftar kategori, sitemap, dan URL `/kategori/*`. Siapkan redirect dari URL lama.

---

## PRIORITAS 3 — Perapian kecil

- **R11.** Ubah judul "Jujur, **M**inggu ini sempat hitung uang jajan nggak?" menjadi "Jujur, **m**inggu ini sempat hitung uang jajan nggak?".
- **R12.** Isi alt text untuk gambar cover polling. Saat ini 33 dari 45 kosong (`coverImageAlt` null). Isinya cukup deskripsi singkat isi foto.
- **R13.** Beri satu judul utama (h1) di setiap halaman polling, yaitu judul polling-nya, supaya lebih baik untuk SEO dan pembaca layar.
- **R14.** Di `sitemap.xml`, isi `lastmod` dengan tanggal terakhir polling/halaman diubah, jangan selalu tanggal hari ini.

---

## Catatan tambahan
- **Bersihkan data uji.** Hapus 4 suara uji dari UAT tanggal 5 Des 2026 di polling: "Kerja butuh fokus" (k25), "Diskon langsung vs poin belanja" (k11), "Dapat voice note panjang" (k29), dan "Inget transaksi terakhir" (k12).
- **Login demo mati di production.** Login demo pembaca sengaja dimatikan saat `NODE_ENV=production`, sehingga kredensial demo/demo123 tidak bisa dipakai di situs live. Kalau akun demo memang dibutuhkan untuk UAT, siapkan akun uji terpisah atau lingkungan staging.
