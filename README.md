# Tartil Studio

Ubah rekaman murottal jadi video bersubtitle: ayat dikenali otomatis, dipotong per beberapa ayat, lengkap dengan thumbnail. Semua diproses di browser.

Sumber dan izin teks, terjemahan, font, dan mesin suara: [LICENSES.md](LICENSES.md).

    npm install
    npm run dev      # http://localhost:5180
    npm run build    # situs statis di dist/
    npm test

Alur: Mediabunny (baca audio) → TinyASR WASM (teks Arab) → `src/match.ts` (surah dan ayat) → `src/onsets.ts` (waktu)
→ `src/cues.ts` (subtitle) → `src/look.ts` (pratinjau dan video).

Ukur akurasi: `scripts/prepare-audio.sh <qari> <surah>`, `node scripts/transcribe.ts`, `npm run bench`, `node scripts/score.ts` (soal tetap di `test/cases`).
Uji di Chrome: `node scripts/e2e.ts <file di test/audio> <folder hasil> [mp4]` saat server dev berjalan.
Uji potongan dan thumbnail: `node scripts/e2e-clips.ts <file> <ayat per video> <folder hasil> [jumlah yang disimpan]`.

Server produksi tidak boleh mengirim `Content-Encoding: gzip` untuk `*.gz` (bila terjadi, aplikasi tetap bisa membacanya).

## Potong dan thumbnail

- **Potong** (`src/clipper.ts`, `src/ClipPanel.tsx`): ayat dibagi per 1–20 ayat, dipotong di jeda antarayat. Basmalah ikut ayat sesudahnya dan tidak dihitung; ayat yang diulang tidak dipisah. Batas bisa digeser per ayat.
- **Thumbnail** (`src/thumbnail.ts`, `src/ThumbPanel.tsx`): gambar dari rekaman dengan nama surah dan ayat, JPG paling besar 2 MB.

## Gaya subtitle

- **Studio**: Arab satu baris, terjemahan tebal paling banyak dua baris, nomor ayat dalam lingkaran, tepi video digelapkan, nama surah di pojok. Polanya dipelajari dari video publik Ngajilah TV; logo dan font mereka tidak dipakai.
- **Film**: teks putih bergaris tipis di bawah tengah, paling banyak dua baris, mengacu pada panduan subtitle Netflix.
- Tampilan aplikasi memakai abu-abu netral dan satu aksen (`src/app.css`), terang atau gelap mengikuti perangkat.

## Referensi

Alur kerja Tartil Studio terinspirasi dari [kajian-transcriber](https://github.com/ghozysamudra/kajian-transcriber) ([srt.syameela.id](https://srt.syameela.id)) karya ghozysamudra. Repo itu dipakai sebagai referensi; riwayat lengkapnya ada di [LICENSES.md](LICENSES.md). Terima kasih.
