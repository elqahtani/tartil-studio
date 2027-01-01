# Lisensi komponen Tartil

Kode Tartil ditulis sendiri setelah membaca source publik srt.syameela.id (ghozysamudra/kajian-transcriber) untuk memahami
cara kerjanya. Repo itu tidak berlisensi, jadi kodenya tidak boleh disalin. Versi pertama dari pencocokan ayat, pembaca teks,
gambar subtitle, dan pengubah sample rate terlalu dekat dengan rancangan repo itu. Pada 1 Januari 2027 keempatnya (`src/match.ts`,
`src/quran.ts`, `src/look.ts`, `src/to16k.ts`) ditulis ulang oleh agen AI baru yang hanya diberi daftar kebutuhan di
`docs/tulis-ulang`, data, dan tes, tanpa akses ke repo itu atau kode lama. Daftar kebutuhannya ditulis oleh agen yang pernah
membaca keduanya. File lain tidak ditulis ulang. Untuk rilis komersial tetap sebaiknya minta izin tertulis dari penulisnya.

| Komponen | Lisensi | Komersial | Kewajiban |
|---|---|---|---|
| TinyASR (mesin dan model Arab) | Apache-2.0 | Ya | Sertakan lisensi (`public/engine/LICENSE-tinyasr.txt`) |
| Silero VAD | MIT | Ya | Sertakan pemberitahuan hak cipta (`public/engine/LICENSE-silero-vad.txt`) |
| React, Vite, dan dependensinya | MIT, ISC, BSD-3, Apache-2.0 | Ya | Sertakan pemberitahuan |
| Mediabunny | MPL-2.0 | Ya | Bila file Mediabunny diubah, buka perubahannya |
| Font: Amiri, Amiri Quran, Scheherazade New, Noto Naskh Arabic, Lateef, Plus Jakarta Sans, Inter, Poppins, Montserrat, Lora, Oswald | OFL-1.1 | Ya | Jangan dijual sebagai font tersendiri; sertakan hak cipta dan teks lisensi saat rilis |
| Font Mushaf Madinah, KFGQPC Hafs 3.0 | EULA King Fahd Complex | **Font tidak boleh dijual** | Boleh dipakai, disalin, dan disebarkan gratis; file tidak boleh diubah. Keterangan hak ciptanya juga menyebut perlu izin tertulis untuk menggandakan, jadi minta konfirmasi (info@qurancomplex.gov.sa) sebelum rilis komersial |
| Teks ejaan Madinah, KFGQPC Hafs 3.0 | Disediakan di platform pengembang resmi; syarat khusus tidak ditemukan | **Belum jelas** | Isi ayat tidak diubah; cantumkan sumber |
| Teks Al-Qur'an, Tanzil Simple 1.1 | CC BY 3.0 | Ya | Teks tidak boleh diubah; cantumkan sumber dan tautan tanzil.net |
| Terjemahan Kemenag v1.0.1 via QuranEnc | Syarat QuranEnc | **Belum jelas** | Tidak diubah, cantumkan sumber dan versi, ikuti versi terbaru, tanpa iklan tak pantas |
| Terjemahan Inggris Saheeh International v1.1.2 via QuranEnc | Syarat QuranEnc | **Belum jelas** | Sama seperti terjemahan Kemenag |
| Rekaman everyayah.com | Lisensi tidak ditemukan | **Jangan** | Hanya untuk uji lokal; tidak ikut dalam git maupun build |

Syarat QuranEnc tidak menyebut pemakaian komersial. Tartil menghilangkan tanda catatan kaki dan membagi terjemahan
panjang ke beberapa subtitle; tanyakan juga apakah itu masih dianggap "tidak diubah".
