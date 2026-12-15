# Besin veritabanını oluşturma

## Amaç
Uygulamaya gömülen `app/public/data/foods.json` dosyasını üretmek: temel besinler (USDA) ve
Türkiye'deki paketli ürünler (Open Food Facts), tümü 100 g / 100 ml başına değerlerle.

## Adımlar

1. **USDA SR Legacy'yi indir**: `python tools/fetch_usda.py`
   - ~6 MB zip, `.tmp/usda/sr_legacy/` altına açılır. Tek seferlik; SR Legacy 2018'den beri güncellenmiyor.
2. **Open Food Facts Türkiye** (isteğe bağlı): `python tools/fetch_off_tr.py`
   - Tam dökümü (~1,6 GB gzip) diske yazmadan akış halinde okur, yalnızca `countries_tags` içinde
     `en:turkey` olan satırları `.tmp/off/tr_products.jsonl` dosyasına yazar. Aralık 2026'da ~2 dakika sürdü
     (4,96 milyon satırdan 12.190 Türkiye ürünü).
   - Ardından `python tools/fetch_off_names.py`: dökümde adı boş olan ama besin değeri olan ürünlerin
     (~540) Türkçe adlarını barkodla tek tek API'den çeker (`.tmp/off/names.json`, dakikada ~90 istek, ~6 dk).
     Döküm yalnızca ana dildeki adı taşıyor; `product_name_tr` çoğu zaman API'de var.
3. **Veritabanını derle**: `python tools/build_food_db.py`
   - Çıktı: `app/public/data/foods.json` ve `.tmp/food_db_report.md` (sayılar, değer doluluğu, reddedilenler,
     pişirme verimleri, her Türkçe adın USDA açıklaması).
4. **Raporu kontrol et**: Türkçe ad ↔ USDA açıklaması eşleşmeleri, verimler (makul aralık: tahıl/baklagil 2–4,
   et/balık 0,6–0,85) ve doluluk tablosu.
5. **Uygulamayı derle**: `cd app && npm run build`.

## Hazır Türk yemekleri
`tools/data/turkish_dishes.txt` ortalama ev tariflerini (bir tencere, çiğ malzeme gramları) tutar;
`tools/dishes.py` bunları derleme sırasında hesaplar: malzemelerin USDA değerleri toplanır, pişirme
kaybı (buharlaşma/süzülme, tarifteki "kayıp %") düşülür, yönteme göre (haşlama, fırın, kızartma,
ızgara, çiğ) vitamin kaybı uygulanır (USDA Retention Factors Release 6'dan yuvarlanmış tipik değerler),
sonuç 100 g pişmiş yemek başına verilir. Kuru maddenin %90'ından azında bilinen bir besin öğesi "veri
yok" kalır. Yeni yemek: dosyaya `== Ad | yöntem | kayıp % | porsiyon g | eş anlamlılar` başlığı ve
malzeme satırları eklenir; raporun "Hazır yemekler" tablosunda kcal ve makrolar kontrol edilir.
Aralık 2026: 127 yemek. Kaşar için provolone, biber salçası için domates salçası, kadayıf/yufka için
phyllo, pekmez için melas yaklaşık karşılık olarak kullanıldı; sucuk ve pastırmalı yemekler (USDA'da
karşılığı yok) ve tarhana eklenmedi.

## Tane / dilim ağırlıkları
`tools/data/pieces.psv` ("ad | birim | gram") besinlere "1 adet elma", "1 dilim ekmek", "1 diş sarımsak"
girişi için ortalama yenebilir ağırlık verir. Kaynak USDA SR Legacy porsiyon tablosu (`food_portion.csv`,
çoğunlukla "medium"); Türkiye'deki ürün belirgin farklıysa (hıyar, dolmalık/sivri biber, erik, Aydın
inciri, ekmek dilimi, tavuk parçaları) Türk ortalaması alınır ve satırın üstüne "TR" notu düşülür.
Çiğ/pişmiş çiftlerinde yalnızca çiğ hal yazılır; pişmiş hallerin tanesi çiğ tane × verimle türetilir
(1 tavuk fileto: çiğ 200 g → ızgara 153 g). Türetilmesi anlamsız olanlar "yok" birimiyle kapatılır.
Aralık 2026: 250 besin (53'ü türetilmiş).

## Yeni USDA besini eklemek
`tools/data/usda_curated.psv` dosyasına satır ekle: `fdc_id|ad|durum|eşleşme|eş anlamlılar|verim|not`.
- `durum`: `raw` (çiğ), `cooked` (pişmiş), `ready` (olduğu gibi yenen).
- Aynı `eşleşme` anahtarı çiğ ve pişmiş kayıtları bağlar; tam bir `raw` kaydı olmalı.
- Pişmiş karşılığı olmayan çiğ kayıtta `verim` (pişmiş/çiğ ağırlık) elle verilir, ör. kırmızı mercimek 2,4.
- `not` = `z`: ABD ürünü zenginleştirilmiş undan yapılmış; uygulamada uyarı gösterilir.
- fdc_id bulmak için `.tmp/usda/sr_legacy/.../food.csv` içinde açıklamaya göre ara.

## Öğrenilenler ve kısıtlar
- **TürKomp kullanılmıyor**: sitenin alt bilgisinde "içeriğin izinsiz kopyalanması ve dağıtılması yasaktır"
  yazıyor; veriler yalnızca sitede kişisel görüntüleme için ücretsiz, toplu kullanım ücretli lisans istiyor
  (bursagida@tarimorman.gov.tr). İzin alınırsa ayrı bir araçla eklenebilir.
- **Open Food Facts arama API'si (v1 ve v2) 2026'da hesap istiyor**; barkodla tek ürün sorgusu
  (`/api/v2/product/<barkod>`) hâlâ açık. Toplu veri için tek hesapsız yol günlük CSV dökümü.
  Döküm sekmeyle ayrılmış, tırnaksız (`csv.QUOTE_NONE`); besinler `_100g` sütunlarında **gram** cinsinden
  (vitamin/mineral dahil), enerji kcal.
- **Zenginleştirme**: ABD'de un, pirinç, makarna demir/B vitamini/folik asitle zenginleştirilir, Türkiye'de
  zorunlu değil. Mümkünse `unenriched` kayıtlar seçildi; seçilemeyen unlu mamuller `z` notuyla işaretli.
- **Süt**: ABD sütü D vitaminli; `without added vitamin A and vitamin D` kayıtları seçildi.
- **Verim hesabı**: yağsız kuru madde (100 − su − yağ) pişirmede korunur varsayımıyla
  `verim = çiğ_YKM / pişmiş_YKM`. Haşlanan sebzelerde çözünen katı madde suya geçtiği için verim 1'in
  biraz üstünde çıkabilir (pırasa 1,86 gibi); bu yalnızca çiğ ağırlık → pişmiş dönüşümünü etkiler ve
  enerjiyi yaklaşık korur.
- **Boş değer ≠ sıfır**: kaynakta ölçülmemiş besin JSON'a yazılmaz; uygulama "veri yok" gösterir.
  SR Legacy'de biyotin ve iyot hiç yok, florür %14 dolu.
- **Paket ve porsiyon**: OFF `quantity` ("90 g", "1,5 lt", "6 x 25 g") paket miktarına (`pk`),
  `serving_size` ("1 porsiyon (30 g)") porsiyona (`sv`) çevrilir; çoklu pakette tek parça porsiyon sayılır.
  Tam 100 g/ml'lik "porsiyon" çoğunlukla 100 g sütununun kopyası olduğu için alınmaz. Aralık 2026: 5.428
  ürünün 2.760'ında paket, 1.531'inde porsiyon var.
- **Tekrarlanan ürünler** (`tools/dedupe.py`, testleri `python -m unittest discover -s tools`): aynı
  ürün farklı barkodlarla, yeniden basımlarla ya da birkaç gönüllü tarafından tekrar tekrar girilmiş.
  Ad (marka ve paket boyutu çıkarılmış) ve ortak marka aynıysa tek gruptur. Grup içinde sırasıyla:
  porsiyon değerinin 100 g diye girildiği kopyalar atılır → değerler tutuyorsa en güvenilir kayıt alınır
  → çoğunluk tutuyorsa çoğunluk → enerjiler %25'ten fazla farklıysa ayrı ürün (normal/light gibi) kalır →
  bir kayıt güvenilirlikte belirgin öndeyse o → yoksa ortalama (uygulamada not gösterilir). Güvenilirlik:
  OFF bütünlük oranı, besin tablosu fotoğrafı, okutma sayısı, son düzenleme tarihi, veri kalitesi hataları.
  İkinci aşama yalnızca kategori kelimesiyle ("Tutku" / "Tutku bisküvi") ya da eksik markayla ayrışan
  ürünleri, değerleri tutuyorsa birleştirir. Birleşen tüm barkodlar `bx`'te tutulur; uygulama eski
  kimlikleri birleşen ürüne yönlendirir. Aralık 2026: 5.463 geçerli kayıt → 5.117 ürün.
- OFF kayıtlarında enerji makrolarla (4P + 4K + 9Y + 2Lif + 7Alkol) %15 + 15 kcal'den fazla tutmazsa ürün
  reddedilir.
