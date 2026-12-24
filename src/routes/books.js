const express = require('express');
const pool = require('../config/db');
const { authRequired, requireRole } = require('../middleware/auth');

const router = express.Router();

function parsePositiveInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

// Tum kitaplari listele + arama / filtreleme / sayfalama (GET /api/books)
router.get('/', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const kategori = typeof req.query.kategori === 'string' ? req.query.kategori.trim() : '';
    const page = parsePositiveInt(req.query.page) || 1;
    const limit = Math.min(parsePositiveInt(req.query.limit) || 10, 100);
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (q) {
      const like = `%${q}%`;
      conditions.push('(k.baslik LIKE ? OR k.isbn LIKE ? OR y.ad_soyad LIKE ?)');
      params.push(like, like, like);
    }

    if (kategori) {
      conditions.push('k.kategori = ?');
      params.push(kategori);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM kitaplar k
       LEFT JOIN yazarlar y ON y.id = k.yazar_id
       ${whereClause}`,
      params
    );
    const total = Number(countRows[0]?.total || 0);

    const [books] = await pool.query(
      `SELECT k.id, k.baslik, k.isbn, k.yazar_id, y.ad_soyad AS yazar,
              k.yayin_yili, k.kategori, k.toplam_adet, k.musait_adet,
              k.aciklama, k.olusturma_tarihi
       FROM kitaplar k
       LEFT JOIN yazarlar y ON y.id = k.yazar_id
       ${whereClause}
       ORDER BY k.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return res.json({
      books,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error('Kitap listeleme hatasi:', error.message);
    return res.status(500).json({ message: 'Sunucu hatasi.' });
  }
});

// Tek kitap detayi (GET /api/books/:id)
router.get('/:id', async (req, res) => {
  try {
    const bookId = parsePositiveInt(req.params.id);
    if (!bookId) {
      return res.status(400).json({ message: 'Gecersiz kitap ID.' });
    }

    const [rows] = await pool.query(
      `SELECT k.id, k.baslik, k.isbn, k.yazar_id, y.ad_soyad AS yazar,
              k.yayin_yili, k.kategori, k.toplam_adet, k.musait_adet,
              k.aciklama, k.olusturma_tarihi
       FROM kitaplar k
       LEFT JOIN yazarlar y ON y.id = k.yazar_id
       WHERE k.id = ? LIMIT 1`,
      [bookId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Kitap bulunamadi.' });
    }

    return res.json({ book: rows[0] });
  } catch (error) {
    console.error('Kitap detay hatasi:', error.message);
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

    let resolvedAuthorId = yazar_id ? parsePositiveInt(yazar_id) : null;
    let resolvedAuthorName = typeof yazar === 'string' ? yazar.trim() : '';

    if (!baslik || !baslik.trim() || (!resolvedAuthorId && !resolvedAuthorName)) {
      return res.status(400).json({ message: 'Baslik ve yazar zorunludur.' });
    }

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

    const trimmedTitle = baslik.trim();

    const [result] = await pool.query(
      `INSERT INTO kitaplar
        (baslik, isbn, yazar_id, yayin_yili, kategori, toplam_adet, musait_adet, aciklama)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        trimmedTitle,
        isbn ? String(isbn).trim() : null,
        resolvedAuthorId,
        yayin_yili ? Number(yayin_yili) : null,
        kategori ? String(kategori).trim() : null,
        totalCount,
        availableCount,
        aciklama ? String(aciklama).trim() : null,
      ]
    );

    const io = req.app.get('io');
    if (io) {
      const payload = {
        id: result.insertId,
        baslik: trimmedTitle,
        yazar_id: resolvedAuthorId,
        yazar: resolvedAuthorName,
        toplam_adet: totalCount,
        musait_adet: availableCount,
      };
      io.emit('book:created', payload);
      io.emit('notification:live', {
        type: 'book:created',
        title: 'Yeni kitap eklendi',
        message: `${trimmedTitle} kataloğa eklendi.`,
        data: payload,
        timestamp: new Date().toISOString(),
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

// Kitap guncelle (PUT & PATCH /api/books/:id)
async function handleUpdateBook(req, res) {
  try {
    const bookId = parsePositiveInt(req.params.id);
    if (!bookId) {
      return res.status(400).json({ message: 'Gecersiz kitap ID.' });
    }

    const [existingRows] = await pool.query(
      'SELECT * FROM kitaplar WHERE id = ? LIMIT 1',
      [bookId]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ message: 'Kitap bulunamadi.' });
    }
    const current = existingRows[0];

    const {
      baslik,
      isbn,
      yazar_id,
      yazar,
      yayin_yili,
      kategori,
      toplam_adet,
      musait_adet,
      aciklama,
    } = req.body;

    let resolvedAuthorId = current.yazar_id;
    if (yazar_id !== undefined) {
      const parsedAuthorId = parsePositiveInt(yazar_id);
      if (!parsedAuthorId) {
        return res.status(400).json({ message: 'Gecersiz yazar_id.' });
      }
      const [authorRows] = await pool.query(
        'SELECT id FROM yazarlar WHERE id = ? LIMIT 1',
        [parsedAuthorId]
      );
      if (authorRows.length === 0) {
        return res.status(400).json({ message: 'Yazar bulunamadi.' });
      }
      resolvedAuthorId = parsedAuthorId;
    } else if (typeof yazar === 'string' && yazar.trim()) {
      const authorName = yazar.trim();
      const [existingAuthor] = await pool.query(
        'SELECT id FROM yazarlar WHERE ad_soyad = ? LIMIT 1',
        [authorName]
      );
      if (existingAuthor.length > 0) {
        resolvedAuthorId = existingAuthor[0].id;
      } else {
        const [authorRes] = await pool.query(
          'INSERT INTO yazarlar (ad_soyad) VALUES (?)',
          [authorName]
        );
        resolvedAuthorId = authorRes.insertId;
      }
    }

    const nextTitle = baslik !== undefined ? String(baslik).trim() : current.baslik;
    if (!nextTitle) {
      return res.status(400).json({ message: 'Baslik bos birakilamaz.' });
    }

    const nextTotal =
      toplam_adet !== undefined ? Number(toplam_adet) : Number(current.toplam_adet);
    if (!Number.isInteger(nextTotal) || nextTotal < 0) {
      return res.status(400).json({ message: 'Gecersiz toplam_adet.' });
    }

    let nextAvailable =
      musait_adet !== undefined ? Number(musait_adet) : Number(current.musait_adet);
    if (!Number.isInteger(nextAvailable) || nextAvailable < 0) {
      return res.status(400).json({ message: 'Gecersiz musait_adet.' });
    }
    if (nextAvailable > nextTotal) {
      nextAvailable = nextTotal;
    }

    const nextIsbn =
      isbn !== undefined ? (isbn ? String(isbn).trim() : null) : current.isbn;
    const nextYear =
      yayin_yili !== undefined
        ? (yayin_yili ? Number(yayin_yili) : null)
        : current.yayin_yili;
    const nextCategory =
      kategori !== undefined
        ? (kategori ? String(kategori).trim() : null)
        : current.kategori;
    const nextDescription =
      aciklama !== undefined
        ? (aciklama ? String(aciklama).trim() : null)
        : current.aciklama;

    await pool.query(
      `UPDATE kitaplar
       SET baslik = ?, isbn = ?, yazar_id = ?, yayin_yili = ?, kategori = ?,
           toplam_adet = ?, musait_adet = ?, aciklama = ?
       WHERE id = ?`,
      [
        nextTitle,
        nextIsbn,
        resolvedAuthorId,
        nextYear,
        nextCategory,
        nextTotal,
        nextAvailable,
        nextDescription,
        bookId,
      ]
    );

    const [updatedRows] = await pool.query(
      `SELECT k.id, k.baslik, k.isbn, k.yazar_id, y.ad_soyad AS yazar,
              k.yayin_yili, k.kategori, k.toplam_adet, k.musait_adet,
              k.aciklama, k.olusturma_tarihi
       FROM kitaplar k
       LEFT JOIN yazarlar y ON y.id = k.yazar_id
       WHERE k.id = ? LIMIT 1`,
      [bookId]
    );

    const updatedBook = updatedRows[0];
    const io = req.app.get('io');
    if (io) {
      io.emit('book:updated', updatedBook);
      io.emit('notification:live', {
        type: 'book:updated',
        title: 'Kitap güncellendi',
        message: `${updatedBook.baslik} (müsait: ${updatedBook.musait_adet}/${updatedBook.toplam_adet})`,
        data: updatedBook,
        timestamp: new Date().toISOString(),
      });
    }

    return res.json({ message: 'Kitap guncellendi.', book: updatedBook });
  } catch (error) {
    console.error('Kitap guncelleme hatasi:', error.message);
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Bu ISBN zaten kayitli.' });
    }
    return res.status(500).json({ message: 'Sunucu hatasi.' });
  }
}

router.put('/:id', authRequired, requireRole('personel'), handleUpdateBook);
router.patch('/:id', authRequired, requireRole('personel'), handleUpdateBook);

// Kitap sil (DELETE /api/books/:id)
router.delete('/:id', authRequired, requireRole('personel'), async (req, res) => {
  try {
    const bookId = parsePositiveInt(req.params.id);
    if (!bookId) {
      return res.status(400).json({ message: 'Gecersiz kitap ID.' });
    }

    const [result] = await pool.query('DELETE FROM kitaplar WHERE id = ?', [bookId]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Kitap bulunamadi.' });
    }

    const io = req.app.get('io');
    if (io) {
      const payload = { id: bookId };
      io.emit('book:deleted', payload);
      io.emit('notification:live', {
        type: 'book:deleted',
        title: 'Kitap silindi',
        message: `Kitap #${bookId} katalogdan kaldırıldı.`,
        data: payload,
        timestamp: new Date().toISOString(),
      });
    }

    return res.status(204).send();
  } catch (error) {
    console.error('Kitap silme hatasi:', error.message);
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      return res
        .status(409)
        .json({ message: 'Odunc kaydi bulunan kitap silinemez.' });
    }
    return res.status(500).json({ message: 'Sunucu hatasi.' });
  }
});

module.exports = router;
