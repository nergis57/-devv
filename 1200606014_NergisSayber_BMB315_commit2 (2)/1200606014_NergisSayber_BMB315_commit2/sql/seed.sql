USE library_db;

-- Not: Asagidaki password_hash degeri ornek yer tutucudur.
-- Gercek giris testi icin bcrypt ile uretilmis hash kullanin.
INSERT IGNORE INTO users (full_name, email, password_hash, role) VALUES
('Kutuphane Yoneticisi', 'admin@library.local', '$2b$10$examplehashforadminseedonly00000000000000000000000000', 'admin'),
('Ornek Uye', 'uye@library.local', '$2b$10$examplehashforuserseedonly00000000000000000000000000', 'user');

INSERT IGNORE INTO authors (name, bio) VALUES
('Sabahattin Ali', 'Turk yazar ve sair.'),
('Orhan Pamuk', 'Nobel odullu Turk yazar.'),
('George Orwell', 'Ingiliz romanci ve denemeci.');

INSERT IGNORE INTO books (title, isbn, author_id, published_year, category, stock_total, stock_available, description) VALUES
('Kurk Mantolu Madonna', '9789753638029', 1, 1943, 'Roman', 3, 3, 'Klasik Turk edebiyati romani.'),
('Kara Kitap', '9789750802496', 2, 1990, 'Roman', 2, 2, 'Istanbul merkezli modern roman.'),
('1984', '9789750718537', 3, 1949, 'Distopya', 4, 4, 'Politik kurgu klasigi.');
