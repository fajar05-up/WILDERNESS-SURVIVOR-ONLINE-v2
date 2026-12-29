WILDERNESS: THE LAST SURVIVOR (ONLINE THREE.JS EDITION)
=======================================================
Full 3D Open World Survival Game — Three.js PBR + Real Shadows + GLTF Loader

CARA MENJALANKAN:
1. Ekstrak folder WILDERNESS-SURVIVOR dari file ZIP ini.
2. Buka folder di Visual Studio Code (VS Code).
3. Jalankan menggunakan ekstensi "Live Server" (klik kanan index.html -> Open with Live Server)
   ATAU jalankan `npx serve .` / `python -m http.server 8080` lalu buka http://localhost:8080.
   (Wajib memakai HTTP server lokal agar ES Module & GLTFLoader berfungsi).

CARA MENGGANTI KARAKTER KE MODEL GTA GRATIS (.GLB):
1. Unduh model karakter 3D gratis berformat .glb (misal dari Mixamo, Sketchfab, atau Kenney).
2. Simpan file tersebut sebagai:
   WILDERNESS-SURVIVOR/assets/character.glb
3. Game akan otomatis memuat `assets/character.glb` (beserta animasi Idle/Walk/Run jika ada).
   Jika file tersebut belum ada, game otomatis memakai karakter PBR realistis bawaan.

KONTROL:
- WASD / Panah    : Bergerak (Atas, Bawah, Kiri, Kanan)
- Mouse           : Putar kamera third-person (klik layar untuk Pointer Lock)
- Scroll Mouse    : Zoom in / out kamera
- Shift           : Sprint
- Ctrl (tahan)    : Jongkok (Crouch)
- Space           : Lompat / Berenang naik
- Klik Kiri (LMB) : Menyerang / Membangun saat Build Mode
- E               : Mengumpulkan sumber daya / Minum air / Tidur / Loot peti
- 1 - 5           : Quick Slot / Pilih struktur saat Build Mode
- I / Tab         : Inventory
- C               : Crafting Menu
- B               : Build Mode
- R               : Putar objek bangunan
- ESC             : Pause / Tutup menu
