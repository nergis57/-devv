# Kutuphane Odunc Takip Sistemi (BMB315)

- **Ogrenci:** 1200606014 - Nergis Sayber
- **Teknolojiler:** Vanilla HTML/CSS/JS, Node.js, Express, MySQL, Socket.io
- **Ek Ozellik:** Socket.io ile canli bildirimler

## Kurulum

1. Depoyu klonlayin ve klasore girin.
2. `npm install` calistirin.
3. `.env.example` dosyasini `.env` olarak kopyalayip MySQL bilgilerini girin.
4. `sql/schema.sql` dosyasini MySQL'de calistirin.
5. `npm start` ile sunucuyu baslatin.

## Yapay Zeka Kullanimi

Mimari planlama ve baslangic iskeleti icin yapay zeka destegi alinmistir; tum kodlar incelenmis ve test edilmistir.

## Test ve Doğrulama

Sunucu `http://localhost:3000` adresinde çalışırken aşağıdaki kontroller tamamlandı:

- **Ön Yüz ve Stok Kontrolü:** Kitap listeleme/ekleme/güncelleme/silme, ödünç ve iade akışları kontrol edildi; `musait_adet = 0` iken ödünç butonunun kilitlendiği doğrulandı.
- **REST API Durum Kodları:** Geçerli `GET` (`200`), oluşturma (`201`/`200`), yetkisiz istek (`401`/`403`) ve geçersiz kayıt (`400`/`404`) yanıtları incelendi.
- **Veritabanı Tutarlılığı:** Ödünç alımda `musait_adet` azaldı, kayıt `oduncte` oldu; iadede stok geri arttı ve durum `iade_edildi` olarak güncellendi.
- **Socket.io İki Sekme Testi:** İki sekmede `http://localhost:3000` açıkken Sekme A'daki kitap/ödünç/iade işlemlerinin Sekme B'de sayfa yenilemeden (`F5` olmadan) güncellendiği gözlendi.
- **Güvenlik ve Repo Kontrolü:** `.env` ve `node_modules` repoya dahil edilmedi; kimlik doğrulama ve rol kontrolleri doğrulandı.

## Güvenlik Önlemleri
- **Ortam değişkenleri ve gizli anahtarlar:** `.env` ve `node_modules/` `.gitignore` ile hariç tutulmuştur; şablon için `.env.example` kullanılmıştır ve hassas ayarlar kodda sabitlenmeden `process.env` üzerinden okunur.
- **Parola güvenliği:** Kullanıcı parolaları düz metin yerine `bcrypt` ile hashlenerek saklanır.
- **SQL enjeksiyonu koruması:** Veritabanı sorgularında parametreli ifadeler (`?` / prepared statements) kullanılır.
- **Kimlik doğrulama ve yetkilendirme:** Korumalı API uçlarında oturum/token ve rol kontrolü uygulanır (`401`/`403`).
- **Hata ve çıktı kontrolü:** Hata yanıtlarında dahili sistem detayları yerine sade mesajlar döndürülür.
