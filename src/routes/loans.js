const express = require('express');
const db = require('../config/db');
const { authRequired, requireRole } = require('../middleware/auth');

const router = express.Router();

// Odunc kayitlarini listele (personel tumunu, uye kendi kayitlarini gorur)
router.get('/', authRequired, async (req, res, next) => {
  try {
    let sql = `
      SELECT o.id, o.kullanici_id, k.ad_soyad AS uye_adi, o.kitap_id, b.baslik AS kitap_basligi,
             o.alis_tarihi, o.son_teslim_tarihi, o.iade_tarihi, o.durum
      FROM odunc_islemleri o
      JOIN kullanicilar k ON k.id = o.kullanici_id
      JOIN kitaplar b ON b.id = o.kitap_id
    `;
    const params = [];

    if (req.user.rol !== 'personel') {
      sql += ' WHERE o.kullanici_id = ?';
      params.push(req.user.id);
    }

    sql += ' ORDER BY o.id DESC';
    const [rows] = await db.query(sql, params);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// Yeni odunc kaydi olustur (201)
router.post('/', authRequired, async (req, res, next) => {
  const conn = await db.getConnection();
  try {
    const kitapId = Number(req.body.kitap_id);
    const hedefKullaniciId =
      req.user.rol === 'personel' && req.body.kullanici_id
        ? Number(req.body.kullanici_id)
        : req.user.id;
    const gunSayisi = Number(req.body.gun_sayisi) || 14;

    if (!Number.isInteger(kitapId) || kitapId <= 0) {
      return res.status(400).json({ error: 'Gecerli bir kitap_id girin.' });
    }

    await conn.beginTransaction();

    const [books] = await conn.query(
      'SELECT id, baslik, musait_adet FROM kitaplar WHERE id = ? FOR UPDATE',
      [kitapId]
    );
    if (!books.length) {
      await conn.rollback();
      return res.status(404).json({ error: 'Kitap bulunamadi.' });
    }
    if (books[0].musait_adet <= 0) {
      await conn.rollback();
      return res.status(400).json({ error: 'Kitabin musait kopyasi yok.' });
    }

    const sonTeslim = new Date(Date.now() + gunSayisi * 24 * 60 * 60 * 1000);
    const [insertRes] = await conn.query(
      `INSERT INTO odunc_islemleri (kullanici_id, kitap_id, son_teslim_tarihi, durum)
       VALUES (?, ?, ?, 'oduncte')`,
      [hedefKullaniciId, kitapId, sonTeslim]
    );

    await conn.query(
      'UPDATE kitaplar SET musait_adet = musait_adet - 1 WHERE id = ?',
      [kitapId]
    );

    await conn.commit();

    const io = req.app.get('io');
    if (io) {
      io.emit('notification', {
        type: 'loan_created',
        message: `"${books[0].baslik}" kitabi odunc verildi.`,
        loanId: insertRes.insertId,
        timestamp: new Date().toISOString()
      });
    }

    return res.status(201).json({
      id: insertRes.insertId,
      kitap_id: kitapId,
      kullanici_id: hedefKullaniciId,
      durum: 'oduncte'
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// Kitap iade al (200)
router.patch('/:id/return', authRequired, async (req, res, next) => {
  const conn = await db.getConnection();
  try {
    const loanId = Number(req.params.id);
    if (!Number.isInteger(loanId) || loanId <= 0) {
      return res.status(400).json({ error: 'Gecersiz odunc ID.' });
    }

    await conn.beginTransaction();

    const [loans] = await conn.query(
      `SELECT o.id, o.kullanici_id, o.kitap_id, o.durum, b.baslik
       FROM odunc_islemleri o
       JOIN kitaplar b ON b.id = o.kitap_id
       WHERE o.id = ? FOR UPDATE`,
      [loanId]
    );

    if (!loans.length) {
      await conn.rollback();
      return res.status(404).json({ error: 'Odunc kaydi bulunamadi.' });
    }

    const loan = loans[0];
    if (req.user.rol !== 'personel' && loan.kullanici_id !== req.user.id) {
      await conn.rollback();
      return res.status(403).json({ error: 'Bu kaydi iade alma yetkiniz yok.' });
    }

    if (loan.durum === 'iade_edildi') {
      await conn.rollback();
      return res.status(400).json({ error: 'Bu kitap zaten iade edilmis.' });
    }

    await conn.query(
      `UPDATE odunc_islemleri
       SET durum = 'iade_edildi', iade_tarihi = NOW()
       WHERE id = ?`,
      [loanId]
    );
    await conn.query(
      'UPDATE kitaplar SET musait_adet = musait_adet + 1 WHERE id = ?',
      [loan.kitap_id]
    );

    await conn.commit();

    const io = req.app.get('io');
    if (io) {
      io.emit('notification', {
        type: 'loan_returned',
        message: `"${loan.baslik}" kitabi iade alindi.`,
        loanId,
        timestamp: new Date().toISOString()
      });
    }

    return res.json({ id: loanId, durum: 'iade_edildi' });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// Kayit silme (sadece personel - 204)
router.delete('/:id', authRequired, requireRole('personel'), async (req, res, next) => {
  try {
    const loanId = Number(req.params.id);
    const [result] = await db.query('DELETE FROM odunc_islemleri WHERE id = ?', [loanId]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Kayit bulunamadi.' });
    }
    return res.status(204).send();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
