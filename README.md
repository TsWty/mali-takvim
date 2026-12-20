# Mali Takvim — SMMM Asistanı (PWA)

Mali müşavirler için **0 TL sunucu maliyetli**, telefonlara uygulama gibi yüklenebilen dinamik Türkiye Vergi ve e-Defter Takvimi.

## Özellikler
- **Dinamik Vergi Takvimi:** Muhtasar & SGK, Damga Vergisi, KDV, Geçici Vergi, Yıllık Gelir Vergisi, Kurumlar Vergisi ve e-Defter Berat tarihlerini otomatik hesaplar.
- **Otomatik Tatil Kaydırması:** Hafta sonları, sabit resmi tatiller ve 2025–2030 Ramazan/Kurban Bayramları nedeniyle son günü tatile denk gelen işlemleri otomatik ilk iş gününe kaydırır.
- **Aylık Özet:** Uygulama açılışında o ayki toplam işlem sayısını, bugün son günü olanları ve en yakın tarihi özetler.
- **GİB Süre Uzatmaları:**
  - `.github/workflows/update-gib.yml` günde 2 kez GİB duyurularını kontrol eder (`scripts/check_gib.py`).
  - Uygulama içindeki **"⏳ Süre Uzat"** butonuyla anlık manuel uzatma da girilebilir.
- **Telefon Takvimine Aktarım (`.ics`):** Tek dokunuşla tüm yılın takvimini (3 gün önce ve son gün sabah 09:00 alarmlarıyla) Google Takvim / Apple Takvim'e aktarır.

## GitHub & Vercel'e Yayınlama (0 TL)
1. Bu klasörü yeni bir GitHub reposuna gönderin:
   ```powershell
   git remote add origin https://github.com/KULLANICI_ADINIZ/mali-takvim.git
   git branch -M main
   git push -u origin main
   ```
2. **Vercel ile Yayınlama:**
   ```powershell
   npx vercel --prod
   ```
   (Veya `vercel.com` üzerinden GitHub reponuzu seçip **Deploy** edin; her `git push` sonrası otomatik güncellenir.)
3. **Telefona Kurulum:**
   - **Android (Chrome):** Yayınlanan linki açın → Sağ üst menü (`⋮`) → **"Uygulamayı yükle"**
   - **iPhone (Safari):** Yayınlanan linki açın → Paylaş (`□↑`) → **"Ana Ekrana Ekle"**
