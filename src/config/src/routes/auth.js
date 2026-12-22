const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_key';

// Kayit ol (POST /api/auth/register)
router.post('/register', async (req, res) => {
  try {
    const { ad_soyad, email, sifre } = req.body;

    if (!ad_soyad || !email || !sifre) {
      return res.status(400).json({ message: 'Ad soyad, e-posta ve sifre zorunludur.' });
    }

    const [existing] = await pool.query('SELECT id FROM kullanicilar WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(409).json({ message: 'Bu e-posta zaten kayitli.' });
    }

    const hashedPassword = await bcrypt.hash(sifre, 10);

    const [result] = await pool.query(
      'INSERT INTO kullanicilar (ad_soyad, email, sifre) VALUES (?, ?, ?)',
      [ad_soyad, email, hashedPassword]
    );

    return res.status(201).json({
      message: 'Kayit basarili.',
      userId: result.insertId,
    });
  } catch (error) {
    console.error('Register hatasi:', error.message);
    return res.status(500).json({ message: 'Sunucu hatasi.' });
  }
});

// Giris yap (POST /api/auth/login)
router.post('/login', async (req, res) => {
  try {
    const { email, sifre } = req.body;

    if (!email || !sifre) {
      return res.status(400).json({ message: 'E-posta ve sifre zorunludur.' });
    }

    const [users] = await pool.query(
      'SELECT id, ad_soyad, email, sifre, rol FROM kullanicilar WHERE email = ?',
      [email]
    );

    if (users.length === 0) {
      return res.status(401).json({ message: 'Gecersiz e-posta veya sifre.' });
    }

    const user = users[0];
    const isMatch = await bcrypt.compare(sifre, user.sifre);

    if (!isMatch) {
      return res.status(401).json({ message: 'Gecersiz e-posta veya sifre.' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, rol: user.rol },
      JWT_SECRET,
      { expiresIn: '1d' }
    );

    return res.json({
      message: 'Giris basarili.',
      token,
      user: {
        id: user.id,
        ad_soyad: user.ad_soyad,
        email: user.email,
        rol: user.rol,
      },
    });
  } catch (error) {
    console.error('Login hatasi:', error.message);
    return res.status(500).json({ message: 'Sunucu hatasi.' });
  }
});

module.exports = router;
