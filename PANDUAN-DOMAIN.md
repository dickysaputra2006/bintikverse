# Memasang domain sendiri untuk pembayaran BintikVerse

## Kenapa perlu

Internet XL memblokir alamat `bintikverse-bayar.dicckysaputra1.workers.dev` (dialihkan ke `blockpage.xlaxiata.id`), sehingga tombol buat QR gagal dengan `ERR_CONNECTION_TIMED_OUT`. Kode dan Worker tidak rusak. Dengan domain sendiri, Worker yang sama mendapat alamat baru. Alamat web BintikVerse tidak berubah.

**Kalau pembeli hanya bayar lewat laptop stan, domain tidak perlu dibeli.** Cukup lakukan "Cara cepat" di bawah.

## Cara cepat (khusus laptop stan, gratis)

- [ ] Chrome: buka `chrome://settings/security`. Edge: `edge://settings/privacy`.
- [ ] Nyalakan **Gunakan DNS aman**, pilih **Cloudflare (1.1.1.1)**.
- [ ] Buka `https://bintikverse-bayar.dicckysaputra1.workers.dev/status?order_id=x`. Berhasil kalau muncul `{"error":"order_id tidak valid."}`.
- [ ] Coba tombol buat QR.

## Pasang domain sendiri (untuk pembeli yang pakai HP sendiri)

Kerjakan beberapa hari sebelum bazar, karena aktivasi domain bisa makan waktu sampai sehari.

Di bawah, ganti `namakamu.my.id` dengan domain yang kamu beli.

### 1. Beli domain

- [ ] Beli di penjual domain (Niagahoster, Domainesia, Rumahweb, atau lainnya). Akhiran `.my.id` biasanya paling murah. Cek harga tahun pertama **dan** harga perpanjangan.

### 2. Sambungkan ke Cloudflare

- [ ] Di https://dash.cloudflare.com pilih **Add a domain**, isi `namakamu.my.id`, pilih paket **Free**.
- [ ] Salin dua **nameserver** yang diberikan Cloudflare.
- [ ] Di penjual domain, buka pengaturan **Nameserver**, ganti dengan dua nameserver tadi.
- [ ] Tunggu sampai status domain di Cloudflare jadi **Active**.

### 3. Pasang domain ke Worker

- [ ] **Workers & Pages** → `bintikverse-bayar` → **Settings** → **Domains & Routes** → **Add** → **Custom domain**.
- [ ] Isi `bayar.namakamu.my.id`, simpan.
- [ ] Variabel `ALLOWED_ORIGIN` **jangan diubah**.

### 4. Beri tahu GitHub

- [ ] Repo `bintikverse` → **Settings** → **Secrets and variables** → **Actions** → tab **Variables**.
- [ ] Ubah `PAYMENT_API_URL` menjadi `https://bayar.namakamu.my.id` (tanpa garis miring di akhir).
- [ ] Tab **Actions** → buka jalannya deploy terakhir → **Re-run all jobs** → tunggu centang hijau.

### 5. Tes

- [ ] Matikan dulu **DNS aman** di browser, supaya kondisinya sama seperti pembeli.
- [ ] Dari internet XL, buka `https://www.bintikverse.web.id/status?order_id=x`. Harus muncul `{"error":"order_id tidak valid."}`.
- [ ] Buka web, muat ulang dengan Ctrl+F5, buat QR, lalu bayar tes dengan harga kecil (lihat bagian 3 di `PANDUAN-BAZAR.md`).
- [ ] Coba juga dari HP dengan operator lain.
- [ ] Kembalikan `PRICE` ke harga asli.

## Kalau masih gagal

| Gejala | Kemungkinan |
|---|---|
| Status domain belum **Active** | Nameserver belum diganti atau masih menunggu. |
| Alamat tes masih timeout | Domain baru juga terblokir, atau pemasangan di Worker belum selesai. |
| Web masih memanggil `workers.dev` | Belum **Re-run all jobs**, atau browser masih menyimpan versi lama (Ctrl+F5). |
| Error CORS | `ALLOWED_ORIGIN` berubah. Harus `https://dickysaputra2006.github.io`. |
