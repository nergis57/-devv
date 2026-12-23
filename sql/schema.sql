CREATE DATABASE IF NOT EXISTS kutuphane_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE kutuphane_db;

CREATE TABLE IF NOT EXISTS kullanicilar (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ad_soyad VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  sifre_hash VARCHAR(255) NOT NULL,
  rol ENUM('uye', 'personel') NOT NULL DEFAULT 'uye',
  olusturma_tarihi TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS yazarlar (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ad_soyad VARCHAR(120) NOT NULL,
  ulke VARCHAR(80),
  biyografi TEXT,
  olusturma_tarihi TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS kitaplar (
  id INT AUTO_INCREMENT PRIMARY KEY,
  baslik VARCHAR(200) NOT NULL,
  isbn VARCHAR(30) UNIQUE,
  yazar_id INT NOT NULL,
  yayin_yili INT,
  kategori VARCHAR(80),
  toplam_adet INT NOT NULL DEFAULT 1,
  musait_adet INT NOT NULL DEFAULT 1,
  aciklama TEXT,
  olusturma_tarihi TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_kitap_yazar
    FOREIGN KEY (yazar_id) REFERENCES yazarlar(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS odunc_islemleri (
  id INT AUTO_INCREMENT PRIMARY KEY,
  kullanici_id INT NOT NULL,
  kitap_id INT NOT NULL,
  alis_tarihi DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  son_teslim_tarihi DATETIME NOT NULL,
  iade_tarihi DATETIME NULL,
  durum ENUM('oduncte', 'iade_edildi', 'gecikti') NOT NULL DEFAULT 'oduncte',
  CONSTRAINT fk_odunc_kullanici
    FOREIGN KEY (kullanici_id) REFERENCES kullanicilar(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT fk_odunc_kitap
    FOREIGN KEY (kitap_id) REFERENCES kitaplar(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
);

INSERT IGNORE INTO yazarlar (id, ad_soyad, ulke, biyografi) VALUES
  (1, 'Sabahattin Ali', 'Türkiye', 'Türk yazar ve şair.'),
  (2, 'George Orwell', 'İngiltere', 'Roman ve deneme yazarı.'),
  (3, 'Fyodor Dostoyevski', 'Rusya', 'Rus romancı.');

INSERT IGNORE INTO kitaplar (id, baslik, isbn, yazar_id, yayin_yili, kategori, toplam_adet, musait_adet, aciklama) VALUES
  (1, 'Kürk Mantolu Madonna', '9789753638029', 1, 1943, 'Roman', 3, 3, 'Klasik Türk edebiyatı eseri.'),
  (2, '1984', '9789750718533', 2, 1949, 'Distopya', 2, 2, 'Politik kurgu romanı.'),
  (3, 'Suç ve Ceza', '9789754589023', 3, 1866, 'Klasik', 2, 2, 'Psikolojik roman.');
