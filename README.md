# CADstream

FRC takımları için ortak çalışma alanı. Her takım kendi ortamını açar; ortada robotun
**Onshape assembly'sinin canlı 3D görüntüsü** durur, Onshape'te yeni parça eklendikçe
görüntü kendiliğinden güncellenir. Takım üyeleri modelin üzerine iğnelenmiş **not, soru ve
tavsiye** bırakabilir, zaman çizelgesiyle robotun nasıl geliştiğini geriye doğru izleyebilir.

## Nasıl çalışıyor?

```
Onshape ──(webhook: değişiklik / versiyon / dışa aktarım bitti)──▶ /api/onshape/webhook
   ▲                                                                   │
   │  glTF dışa aktarımı (asenkron)                                     ▼
   └──────────────────── sunucu (Vercel) ──▶ Supabase Storage (.glb) + snapshots tablosu
                                                    │
                       tarayıcılar ◀── Supabase Realtime (yeni görüntü, notlar) ──┘
```

- Onshape'te bir değişiklik olunca Onshape siteye **webhook** ile haber verir.
- Site assembly'yi glTF olarak dışa aktarır, dosyayı Supabase Storage'a koyar ve bir
  "snapshot" kaydı açar. Sayfası açık olan herkes yeni modeli anında görür.
- **Kota koruması:** Ücretsiz/öğrenci Onshape hesaplarında API anahtarı yılda **2.500 çağrı**
  hakkı verir. Webhook bildirimleri kotadan düşmez, ama her dışa aktarım yaklaşık 3 çağrıdır.
  Bu yüzden otomatik güncelleme en fazla `AUTO_SYNC_MIN_MINUTES` dakikada (varsayılan 10) bir
  yapılır. Onshape'te **versiyon oluşturmak** ya da sitede **"Şimdi güncelle"** demek hemen
  günceller. Ayarlar penceresinde kullanılan çağrı sayısı görünür.
- Uygulama ileride Onshape App Store'da yayınlanırsa (OAuth) çağrı limiti tamamen kalkar.

## Kurulum

### 1. Supabase
1. [supabase.com](https://supabase.com) üzerinde ücretsiz bir proje aç.
2. **SQL Editor**'a `supabase/schema.sql` dosyasının tamamını yapıştırıp çalıştır.
   (Tablolar, güvenlik kuralları, `models` depolama kovası ve Realtime ayarı kurulur.)
3. **Project Settings → API** sayfasından `URL`, `anon` ve `service_role` anahtarlarını al.
4. İsteğe bağlı: **Authentication → Providers → Email** altında "Confirm email" kapatılırsa
   üyeler e-posta doğrulamadan hemen girebilir.

### 2. Vercel
1. [vercel.com](https://vercel.com) üzerinde bu GitHub reposunu içe aktar (Next.js otomatik tanınır).
2. **Environment Variables** kısmına `.env.example` dosyasındaki değişkenleri gir:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `ENCRYPTION_KEY`: uzun rastgele bir metin (örn. `openssl rand -hex 32`). Sonradan değiştirme.
   - `APP_URL`: sitenin adresi, örn. `https://cadstream.vercel.app`
3. Deploy et.

### 3. Onshape
1. Onshape'te sağ üstten **My account → Developer → API keys** bölümünden bir anahtar oluştur
   (OAuth2 Read + Write izinleri yeterli). Secret key bir kez gösterilir, kopyala.
2. Sitede hesap aç → **Yeni takım ortamı oluştur**.
3. Takım sayfasında **Onshape ayarları**: robotun assembly sekmesinin adresini
   (`https://cad.onshape.com/documents/…/w/…/e/…`) ve anahtarları yapıştır.
4. Takım arkadaşları siteye kayıt olup sağ üstteki **davet kodu** ile katılır.

## Geliştirme

```bash
npm install
cp .env.example .env.local   # değerleri doldur
npm run dev                  # http://localhost:3000
npm test                     # birim testleri
```

Yerelde Onshape webhook'ları siteye ulaşamaz (herkese açık HTTPS gerekir). "Şimdi güncelle"
butonu ve sayfadaki yedek kontrol yerelde de çalışır; canlı bildirim için Vercel'e yükle ya da
`APP_URL`'i bir tünel adresine (ngrok vb.) ayarla.

## Yapı

| Yol | Ne yapar |
| --- | --- |
| `supabase/schema.sql` | Veritabanı, RLS kuralları, RPC'ler, depolama |
| `src/lib/onshape/` | Onshape API imzalama ve URL çözme |
| `src/lib/sync.ts` | glTF dışa aktarımı başlatma/tamamlama, kota kuralları |
| `src/app/api/onshape/webhook` | Onshape bildirimleri |
| `src/app/api/teams/[teamId]/onshape` | Takımı bir assembly'ye bağlama / bağlantıyı kaldırma |
| `src/app/api/teams/[teamId]/sync` | Elle ve otomatik güncelleme |
| `src/components/workspace/` | 3D görüntüleyici, notlar, zaman çizelgesi |
