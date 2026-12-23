const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-prod';

// Kayit ol (varsayilan rol: uye)
router.post('/register', async (req, res, next) => {
  try {
    const { ad_soyad, email, eposta, sifre } = req.body;
    const rawEmail = email || eposta;

    if (!ad_soyad || !ad_soyad.trim() || !rawEmail || !rawEmail.trim() || !sifre) {
      return res.status(400).json({ error: 'Ad soyad, e-posta ve sifre zorunludur.' });
    }
    if (sifre.length < 6) {
      return res.status(400).json({ error: 'Sifre en az 6 karakter olmalidir.' });
    }

    const normalizedEmail = rawEmail.trim().toLowerCase();
    const [existing] = await db.query(
      'SELECT id FROM kullanicilar WHERE email = ?',
      [normalizedEmail]
    );
    if (existing.length > 0) {
      return res.status(409).json({ error: 'Bu e-posta adresi zaten kayitli.' });
    }

    const sifreHash = await bcrypt.hash(sifre, 10);
    const [result] = await db.query(
      `INSERT INTO kullanicilar (ad_soyad, email, sifre_hash, rol)
       VALUES (?, ?, ?, 'uye')`,
      [ad_soyad.trim(), normalizedEmail, sifreHash]
    );

    const user = {
      id: result.insertId,
      ad_soyad: ad_soyad.trim(),
      email: normalizedEmail,
      eposta: normalizedEmail,
      rol: 'uye'
    };

    const token = jwt.sign(
      { id: user.id, rol: user.rol, ad_soyad: user.ad_soyad },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

// Giris yap
router.post('/login', async (req, res, next) => {
  try {
    const { email, eposta, sifre } = req.body;
    const rawEmail = email || eposta;

    if (!rawEmail || !sifre) {
      return res.status(400).json({ error: 'E-posta ve sifre zorunludur.' });
    }

    const normalizedEmail = rawEmail.trim().toLowerCase();
    const [rows] = await db.query(
      'SELECT id, ad_soyad, email, sifre_hash, rol FROM kullanicilar WHERE email = ?',
      [normalizedEmail]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Gecersiz e-posta veya sifre.' });
    }

    const userRow = rows[0];
    const valid = await bcrypt.compare(sifre, userRow.sifre_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Gecersiz e-posta veya sifre.' });
    }

    const token = jwt.sign(
      { id: userRow.id, rol: userRow.rol, ad_soyad: userRow.ad_soyad },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.json({
      token,
      user: {
        id: userRow.id,
        ad_soyad: userRow.ad_soyad,
        email: userRow.email,
        eposta: userRow.email,
        rol: userRow.rol
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
