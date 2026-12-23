const express = require('express');
const pool = require('../config/db');

const router = express.Router();

// Tum kitaplari listele (GET /api/books)
router.get('/', async (req, res) => {
  try {
    const [books] = await pool.query(
  `SELECT k.id, k.baslik, k.isbn, k.yazar_id, y.ad_soyad AS yazar,
          k.yayin_yili, k.kategori, k.toplam_adet, k.musait_adet,
          k.aciklama, k.olusturma_tarihi
   FROM kitaplar k
   LEFT JOIN yazarlar y ON y.id = k.yazar_id
   ORDER BY k.id DESC`
);
    return res.json({ books });
  } catch (error) {
    console.error('Kitap listeleme hatasi:', error.message);
    return res.status(500).json({ message: 'Sunucu hatasi.' });
  }
});

// Yeni kitap ekle (POST /api/books)
router.post('/', async (req, res) => {
  try {
    const { baslik, yazar, stok } = req.body;

    if (!baslik || !yazar) {
      return res.status(400).json({ message: 'Baslik ve yazar zorunludur.' });
    }

    const stockCount = Number.isInteger(Number(stok)) && Number(stok) >= 0 ? Number(stok) : 1;

    const [result] = await pool.query(
      'INSERT INTO kitaplar (baslik, yazar, stok) VALUES (?, ?, ?)',
      [baslik, yazar, stockCount]
    );

    const io = req.app.get('io');
    if (io) {
      io.emit('book:created', {
        id: result.insertId,
        baslik,
        yazar,
        stok: stockCount,
      });
    }

    return res.status(201).json({
      message: 'Kitap eklendi.',
      bookId: result.insertId,
    });
  } catch (error) {
    console.error('Kitap ekleme hatasi:', error.message);
    return res.status(500).json({ message: 'Sunucu hatasi.' });
  }
});

module.exports = router;
