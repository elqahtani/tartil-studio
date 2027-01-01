# Tartil Studio

**Bacaan jadi subtitle, ayat demi ayat.** Buka rekaman murottal, dan Tartil mencari surah serta ayatnya, menaruh teks mushaf tepat saat dibaca, lalu memotongnya jadi video siap unggah.

**Tidak ada rekaman yang diunggah. Semua berjalan di browser, tanpa akun dan tanpa watermark.**

**[Buka Tartil Studio](https://tartil-studio.sanad-id.workers.dev)**

![Halaman depan Tartil Studio](docs/gambar/depan.png)

## Contoh hasil

Satu rekaman An-Naba' 1–40 (4 menit 56 detik), dengan gaya Studio. Ayatnya dikenali dalam 23 detik di Mac mini, dan satu ayat ditandai untuk diperiksa.

**YouTube, 16:9:** seluruh rekaman menjadi satu video.

![Contoh video YouTube](docs/gambar/contoh-youtube.jpg)

**Reels, Shorts, TikTok, 9:16:** layar penuh, dengan bingkai diatur supaya wajah qari terlihat.

![Contoh video Reels](docs/gambar/contoh-reels.jpg)

**Potong otomatis:** 40 ayat menjadi 8 video berisi 5 ayat, masing-masing dengan thumbnail.

![Contoh potong otomatis](docs/gambar/contoh-potong.jpg)

## Fitur

### Mengenali ayat
- Mencari surah dan ayat otomatis dari suara, atau dibatasi ke satu surah pilihan
- Mengisi waktu mulai dan selesai tiap ayat
- Mengenali basmalah dan ayat yang diulang
- Menandai ayat yang meragukan supaya diperiksa
- Dua mode: teliti dan cepat
- Membaca file video dan audio, misalnya MP4, MP3, dan WAV

### Menyunting
- Daftar ayat: ganti surah, ayat, atau waktunya; tambah dan hapus ayat
- Timeline dengan gelombang suara, zoom, dan ujung ayat yang bisa digeser
- Urungkan dan ulangi
- Hasil kerja tersimpan di browser dan bisa dilanjutkan

### Subtitle
- Teks mushaf Madinah atau ejaan sederhana (Tanzil)
- Terjemahan Indonesia (Kemenag) dan Inggris (Saheeh International)
- 6 gaya siap pakai: Studio, Film, Bersih, Mushaf, Tegas, Kotak
- 6 font Arab dan 6 font Latin, dengan ukuran, warna, garis tepi, bayangan, dan kotak latar
- Sorot kata yang sedang dibaca
- Panjang per baris, ayat, jumlah kata, atau jumlah huruf
- Nomor ayat dalam lingkaran atau kurung; nama surah di bawah teks atau di pojok

### Ukuran video
- 16:9 (YouTube), 9:16 (Reels, Shorts, TikTok), 1:1 dan 4:5 (Instagram), atau ukuran asli
- Layar penuh, atau video utuh dengan latar blur
- Geser dan perbesar bagian yang terlihat
- Panduan area aman untuk video tegak

### Potong otomatis
- Bagi rekaman panjang per 1 sampai 20 ayat: 40 ayat menjadi 8 video berisi 5 ayat
- Potongan jatuh di jeda antarayat; basmalah ikut ayat sesudahnya dan ayat yang diulang tidak dipisah
- Surah baru bisa memulai video baru; sisa ayat bisa digabung ke video terakhir
- Batas bisa digeser per ayat, dan tiap potongan bisa diputar dulu
- Simpan semuanya sekaligus, lengkap dengan thumbnail

### Thumbnail
- Gambar dari adegan mana pun dalam video
- Nama surah (Arab dan Latin) dan nomor ayat terisi otomatis
- Judul, keterangan, dan nama qari atau channel bisa diubah
- Tiga susunan, dengan ukuran teks, warna, dan gelapnya gambar yang bisa diatur
- Disimpan sebagai JPG paling besar 2 MB

![Menu Thumbnail](docs/gambar/thumbnail.png)

### Menyimpan
- Video MP4, beberapa ukuran sekaligus
- Subtitle terpisah: SRT, VTT, dan ASS
- Rekaman suara saja juga bisa menjadi video

### Tampilan
- Mode terang dan gelap, mengikuti perangkat atau dipilih sendiri
- Tata letak untuk komputer dan HP

## Privasi

- Pengenalan suara, pemotongan, dan pembuatan video berjalan di perangkat pengguna. Tidak ada server yang menerima rekaman.
- Tidak ada akun, analitik, iklan, atau pelacak.
- Hasil build memakai Content Security Policy, sehingga browser menolak permintaan data ke server lain. Diuji lewat `scripts/e2e-landing.ts`.
- Yang diunduh hanya aplikasinya. Mesin suara sekitar 34 MB diunduh sekali, lalu disimpan di browser.
- Hasil kerja dan pengaturan hanya tersimpan di browser itu.

## Yang perlu diketahui

- Butuh browser dengan WebCodecs; diuji di Chrome. Safari dan HP sungguhan belum diuji.
- Selain di `localhost`, situs harus dibuka lewat HTTPS.
- Pengenalan bisa keliru. Periksa ayat dan waktunya sebelum video diunggah.

## Menjalankan

    npm install
    npm run dev      # http://localhost:5180
    npm run build    # situs statis di dist/
    npm test

Untuk menayangkan di Cloudflare Workers: `npx wrangler@4 login`, lalu `npm run deploy` (pengaturan di `wrangler.jsonc`). Tidak ada kode yang berjalan di server. Model suara dibagi dua saat build karena Cloudflare membatasi 25 MiB per file.

`dist/` adalah situs statis biasa. Server tidak boleh mengirim `Content-Encoding: gzip` untuk `*.gz` (bila terjadi, aplikasi tetap bisa membacanya).

## Cara kerja

| Tahap | Kode |
|---|---|
| Membaca suara dari file | [Mediabunny](https://mediabunny.dev) dan WebCodecs |
| Suara menjadi teks Arab | [TinyASR](https://github.com/dkaraush/tinyasr) (WebAssembly), `src/asr-engine.ts` |
| Mencari surah dan ayat | `src/match.ts` |
| Merapikan waktu mulai dan selesai | `src/onsets.ts` |
| Menyusun dan menggambar subtitle | `src/cues.ts`, `src/look.ts`, `src/frame.ts` |
| Memotong video dan membuat thumbnail | `src/clipper.ts`, `src/thumbnail.ts` |
| Membuat MP4 | `src/export-video.ts` |

Pratinjau dan video digambar oleh kode yang sama, jadi hasilnya sama dengan yang terlihat.

## Pengujian

Uji di Chrome membutuhkan server dev dan rekaman di `test/audio` (tidak ikut di repo):

    node scripts/e2e.ts <file> <folder hasil> [mp4]
    node scripts/e2e-clips.ts <file> <ayat per video> <folder hasil> [jumlah yang disimpan]
    node scripts/e2e-theme.ts <file> <folder hasil>
    APP_URL=<alamat hasil build> node scripts/e2e-landing.ts <file> <folder hasil>

Akurasi: `scripts/prepare-audio.sh <qari> <surah>`, `node scripts/transcribe.ts`, `npm run bench`, `node scripts/score.ts`.

## Referensi dan lisensi

Alur kerja Tartil Studio terinspirasi dari [kajian-transcriber](https://github.com/ghozysamudra/kajian-transcriber) ([srt.syameela.id](https://srt.syameela.id)) karya ghozysamudra. Repo itu dipakai sebagai referensi; riwayat lengkapnya ada di [LICENSES.md](LICENSES.md). Terima kasih.

Sumber dan izin teks Al-Qur'an, terjemahan, font, dan mesin suara ada di [LICENSES.md](LICENSES.md). Font Mushaf Madinah tidak boleh dijual atau diubah. Kode Tartil Studio sendiri belum diberi lisensi.

Pola gaya Studio dipelajari dari video publik Ngajilah TV, tanpa memakai logo atau font mereka. Gaya Film mengacu pada panduan subtitle Netflix.
