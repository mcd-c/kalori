# Kalori

Kişisel, internetsiz kalori ve besin takibi. iPhone'da Safari'den "Ana Ekrana Ekle" ile kurulan bir PWA;
bütün kayıtlar telefonda (IndexedDB) kalır.

## Klasörler
- `app/` — uygulama (Vite + Svelte 5 + TypeScript, Dexie, Chart.js, Tesseract.js, zxing)
- `tools/` — besin veritabanını üreten Python betikleri
- `workflows/build_food_db.md` — veritabanı nasıl üretilir, hangi kaynaklar neden seçildi
- `.tmp/` — indirilen ham veri (silinebilir)

## Geliştirme
```
cd app
npm install
npm run dev        # http://localhost:5173
npm test           # birim testleri
npm run check      # tip kontrolü
npm run build      # dist/ : çevrimdışı çalışan derleme
```

## Yayınlama ve iPhone'a kurulum
`main` dalına her gönderimde `.github/workflows/deploy.yml` uygulamayı derleyip GitHub Pages'e yayınlar
(depo ayarlarında Pages kaynağı "GitHub Actions" olmalı). iPhone'da:
1. Safari'de Pages adresini aç, Paylaş → **Ana Ekrana Ekle**.
2. Uygulamayı ana ekrandaki simgeden aç; Ayarlar'da "Çevrimdışı kullanıma hazır" yazana kadar internete bağlı kal.
3. Bundan sonra internet gerekmez. Ana ekran uygulamasının verisi Safari sekmesinden ayrıdır; hep simgeden aç.
Güncellemeler, uygulama internete bağlıyken açıldığında kendiliğinden iner.

## Özellikler
- 686 temel besin (USDA SR Legacy, Türkçe adlı), çiğ/pişmiş eşleşmeleri ve pişirme verimleriyle
- 127 hazır Türk yemeği: ortalama ev tariflerinden malzeme bazında hesaplanmış, porsiyonlu
- 5.117 Türkiye paketli ürünü (Open Food Facts), tekrarlar birleştirilmiş, paket/porsiyon miktarlı
- Gram, ml, adet/dilim (ortalama tane ağırlığı), paket veya porsiyon ile giriş; çiğ ağırlık ↔ pişmiş ağırlık dönüşümü, pişirme şekline göre değerler
- Günlük toplam (öğün yok), 43 besin öğesi; yaş/cinsiyete göre hedefler (DRI) ve üst limitler, hepsi elle ayarlanabilir
- Kendi besinin, tarif (çiğ malzemeler + pişmiş toplam ağırlık), barkod tarama, etiket fotoğrafından değer okuma
- Haftalık/aylık istatistik, su takibi, kilo eğilimi ve adaptif TDEE
- JSON yedek alma/geri yükleme
