
     const express = require('express');
const pool = require('../config/db');
const { authRequired, requireRole } = require('../middleware/auth');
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
router.post('/', authRequired, requireRole('personel'), async (req, res) => {
  try {
    const {
      baslik,
      isbn = null,
      yazar_id,
      yazar,
      yayin_yili = null,
      kategori = null,
      toplam_adet,
      musait_adet,
      stok,
      aciklama = null,
    } = req.body;

    let resolvedAuthorId = yazar_id ? Number(yazar_id) : null;
    let resolvedAuthorName = typeof yazar === 'string' ? yazar.trim() : '';

    if (!baslik || (!resolvedAuthorId && !resolvedAuthorName)) {
      return res.status(400).json({ message: 'Baslik ve yazar zorunludur.' });
    }

    // Yazar ID verilmediyse ad_soyad ile bul veya olustur
    if (!resolvedAuthorId && resolvedAuthorName) {
      const [existing] = await pool.query(
        'SELECT id FROM yazarlar WHERE ad_soyad = ? LIMIT 1',
        [resolvedAuthorName]
      );
      if (existing.length > 0) {
        resolvedAuthorId = existing[0].id;
      } else {
        const [authorRes] = await pool.query(
          'INSERT INTO yazarlar (ad_soyad) VALUES (?)',
          [resolvedAuthorName]
        );
        resolvedAuthorId = authorRes.insertId;
      }
    } else {
      const [authorRows] = await pool.query(
        'SELECT id, ad_soyad FROM yazarlar WHERE id = ? LIMIT 1',
        [resolvedAuthorId]
      );
      if (authorRows.length === 0) {
        return res.status(400).json({ message: 'Gecersiz yazar_id.' });
      }
      resolvedAuthorName = authorRows[0].ad_soyad;
    }

    const rawTotal = toplam_adet ?? stok ?? 1;
    const totalCount =
      Number.isInteger(Number(rawTotal)) && Number(rawTotal) >= 0 ? Number(rawTotal) : 1;

    const rawAvailable = musait_adet ?? totalCount;
    const availableCount =
      Number.isInteger(Number(rawAvailable)) && Number(rawAvailable) >= 0
        ? Math.min(Number(rawAvailable), totalCount)
        : totalCount;

    const [result] = await pool.query(
      `INSERT INTO kitaplar
        (baslik, isbn, yazar_id, yayin_yili, kategori, toplam_adet, musait_adet, aciklama)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        baslik.trim(),
        isbn || null,
        resolvedAuthorId,
        yayin_yili ? Number(yayin_yili) : null,
        kategori || null,
        totalCount,
        availableCount,
        aciklama || null,
      ]
    );

    const io = req.app.get('io');
    if (io) {
      io.emit('book:created', {
        id: result.insertId,
        baslik: baslik.trim(),
        yazar_id: resolvedAuthorId,
        yazar: resolvedAuthorName,
        toplam_adet: totalCount,
        musait_adet: availableCount,
      });
    }

    return res.status(201).json({
      message: 'Kitap eklendi.',
      bookId: result.insertId,
    });
  } catch (error) {
    console.error('Kitap ekleme hatasi:', error.message);
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Bu ISBN zaten kayitli.' });
    }
    return res.status(500).json({ message: 'Sunucu hatasi.' });
  }
});

module.exports = router;
