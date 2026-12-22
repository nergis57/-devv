const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
require('dotenv').config();

const pool = require('./config/db');
const authRoutes = require('./routes/auth');
const booksRoutes = require('./routes/books');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  },
});

app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json());
app.set('io', io);

// Saglik kontrolu
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Rotalar
app.use('/api/auth', authRoutes);
app.use('/api/books', booksRoutes);

// Socket.io baglantilari
io.on('connection', (socket) => {
  console.log('Yeni istemci baglandi:', socket.id);

  socket.on('disconnect', () => {
    console.log('Istemci ayrildi:', socket.id);
  });
});

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  try {
    await pool.testConnection();
    server.listen(PORT, () => {
      console.log(`Sunucu http://localhost:${PORT} adresinde calisiyor.`);
    });
  } catch (error) {
    console.error('Sunucu baslatilamadi:', error.message);
    process.exit(1);
  }
}

startServer();
