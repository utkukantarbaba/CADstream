# CadOn

FRC 6838 X-SHARC takımının özel çalışma alanı. Siteye yalnızca takımın davet koduyla girilir; ortada robotun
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
  Bu yüzden otomatik güncelleme en fazla `AUTO_SYNC_MIN_MINUTES` dakikada (varsayılan 1440 = günde bir) bir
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
2. Supabase panelinde **Organization → Integrations → Vercel** ile Supabase projesini Vercel
   projesine bağla. Supabase anahtarlarını (`NEXT_PUBLIC_SUPABASE_URL`, anon/publishable ve
   service role/secret anahtarı) Vercel'e kendisi yazar ve güncel tutar.
3. İsteğe bağlı: `ENCRYPTION_KEY` (yoksa service role anahtarından türetilir) ve `APP_URL`
   (yoksa Vercel'in üretim adresi kullanılır).
4. `main` dalına her push yeni bir sürüm yayınlar.

### 3. Onshape
1. Onshape'te sağ üstten **My account → Developer → API keys** bölümünden bir anahtar oluştur
   (OAuth2 Read + Write izinleri yeterli). Secret key bir kez gösterilir, kopyala.
2. Sitede hesap aç → **Yeni takım ortamı oluştur**.
3. Takım sayfasında **Onshape ayarları**: robotun assembly sekmesinin adresini
   (`https://cad.onshape.com/documents/…/w/…/e/…`) ve anahtarları yapıştır.
4. Takım arkadaşları **davet kodunu** yazarak kayıt olur. Kodu olmayan hesaplar hiçbir şey göremez.

### Siteye kim girebilir?
Ana projenin (`SITE_TEAM_SLUG`, varsayılan `6838-x-sharc`) ya da bağlı olduğu topluluğun üyeleri. Kural
veritabanındadır (`is_site_member`, `src/lib/migrate.ts` v17). Boş veritabanında açılan ilk proje ana proje olur.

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
