const express = require('express');
const db = require('../config/db');
const { authRequired, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      'SELECT id, ad_soyad, ulke, biyografi FROM yazarlar ORDER BY ad_soyad ASC'
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.post('/', authRequired, requireRole('personel'), async (req, res, next) => {
  try {
    const { ad_soyad, ulke, biyografi } = req.body;
    if (!ad_soyad || !ad_soyad.trim()) {
      return res.status(400).json({ error: 'Yazar adi zorunludur.' });
    }

    const [result] = await db.query(
      'INSERT INTO yazarlar (ad_soyad, ulke, biyografi) VALUES (?, ?, ?)',
      [ad_soyad.trim(), ulke || null, biyografi || null]
    );

    const io = req.app.get('io');
    if (io) {
      io.emit('notification', {
        type: 'author_created',
        message: `Yeni yazar eklendi: ${ad_soyad.trim()}`,
        timestamp: new Date().toISOString()
      });
    }

    return res.status(201).json({ id: result.insertId, ad_soyad: ad_soyad.trim() });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
