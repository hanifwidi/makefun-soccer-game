# Build notes

## Round 2 — perbaikan ChatGPT

The Last Light Match menjadikan lampu stadion bagian dari keputusan sprint. Pada 00:45, lampu mulai menyala dan mengubah pemulihan stamina secara bertahap dari 15 per detik menjadi 18 dekat gawang dan 12 di tengah. Efek berlaku untuk kedua tim. Zona yang lebih terang pada rumput memakai profil yang sama dengan pemulihan stamina. Momentum melacak penguasaan, tembakan dan gol. Gol tetap bernilai satu.

Stadion senja, tribun, tiang lampu, net tiga dimensi dan atlet beranimasi digambar dengan Canvas. Keempat screenshot menggunakan sudut berbeda. Laju tembakan, identitas pemain dan skor diambil dari pertandingan dengan RNG seeded. Babak akhir menyorot tim pemenang serta kejadian pertandingan seperti gol terakhir dan jumlah penyelamatan.

### Pengambilan ulang

Jalankan `node serve.ts --port 8123` lalu gunakan `http://127.0.0.1:8123/` sebagai URL dasar. Set viewport CSS ke 1280×480 dan device scale factor ke 1. Tunggu hingga `window.__world?.capture` sesuai dengan nilai `shot`. Ambil bidang kanvas penuh sebagai JPEG 1280×480. JPEG berkualitas 86–90 bisa dijadikan titik awal. Turunkan kualitas jika ukuran melampaui 256 KiB. Ganti empat JPEG dengan nama yang tepat dan bandingkan juga di ukuran 640×240.

| JPEG | Query | Seed | Yang perlu terlihat |
| --- | --- | --- | --- |
| `1-goal.jpg` | `?shot=goal&seed=1` | 1 | Gol aktual, skor bertambah, pencetak gol melompat, pita konfeti dan tribun bereaksi. Pemilih frame memprioritaskan gol saat akhir pertandingan dan selisih skor kecil. |
| `2-attack.jpg` | `?shot=attack&seed=1` | 1 | Penembak dan kiper lawan dalam satu bingkai, bola yang sudah melaju, garis arah bidik dan persentase daya tembakan aktual. |
| `3-kickoff.jpg` | `?shot=kickoff&seed=1` | 1 | Matahari di atas tribun, skor 0–0 pada 02:00, pandangan lebar serta garis bentuk formasi 2–1–1 di kedua sisi. |
| `4-end.jpg` | `?shot=end&seed=1` | 1 | Lampu menyala penuh pada 00:00, skor hasil simulasi, hasil pertandingan, sorotan pemain tim pemenang jika ada, serta ringkasan tembakan dan penyelamatan. |

Semua query meminta seed 1. Jika seed yang diminta tidak menghasilkan frame gol atau serangan yang memenuhi syarat, pemilih mencoba seed cadangan. Periksa `window.__world.seed` supaya query dan JPEG yang dipakai mencerminkan seed aktual. Jika seed 1 melewatkan gol yang kuat, cek seed 7 atau 12. Perbarui query di `shots.json` sesuai frame yang benar-benar dipakai.

### Perlu dicek Muse

- **Headless dan Chrome.** Dengan server di port 8123, jalankan `node selftest.mjs` menggunakan Node 22. Isi `CHROME_BIN` jika perlu. Periksa sembilan cek headless, load polos, dan interaksi WASD/arrow, klik, Space, Shift, Tab, P, M dan rematch. Coba dua ukuran viewport untuk memastikan posisi klik tetap sesuai dengan target di lapangan.
- **Keseimbangan.** Jalankan probe seed 1–8 pada langkah 1/60 detik. Catat gol total dan margin kemenangan per seed. Sasaran awal 1–6 gol per pertandingan. Perbaikan sudut tembak AI dan pemulihan stamina akhir laga dapat mengubah hasil. Jika skor berulang kali melebihi rentang, coba `SHOT_RANGE` lebih pendek dalam langkah 10 unit dan ulangi keseluruhan probe. Jika skor terlalu sering nol, coba satu langkah sebaliknya.
- **JPEG dan dossier.** Setelah pengambilan ulang, cocokkan keempat JPEG dengan query dan cek batas byte serta resolusi. Self-test mencakup dua build ke direktori bersih, perbandingan byte dan batas dossier 1,5 MiB. Jika JPEG masing-masing lolos tetapi dossier terlalu besar, kurangi kualitas JPEG lalu ukur lagi.
- **Verifikasi tertunda.** Putaran ini diperiksa secara statis. Self-test runtime, permainan di Chrome, ukuran dossier akhir, hasil beberapa seed dan hasil visual screenshot baru perlu diperiksa di sesi Muse.
