const http = require('http');
const path = require('path');
const express = require('express');
const { Server } = require('socket.io');
require('dotenv').config();

const authRoutes = require('./routes/auth');
const booksRoutes = require('./routes/books');
const authorsRoutes = require('./routes/authors');
const loansRoutes = require('./routes/loans');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

app.set('io', io);
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'library-lending-api' });
});

app.use('/api/auth', authRoutes);
app.use('/api/books', booksRoutes);
app.use('/api/authors', authorsRoutes);
app.use('/api/loans', loansRoutes);

// Merkezi hata yakalayici
app.use((err, req, res, next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({ error: err.message || 'Sunucu hatasi olustu.' });
});

io.on('connection', (socket) => {
  socket.emit('notification', {
    type: 'connected',
    message: 'Canli bildirim baglantisi kuruldu.',
    timestamp: new Date().toISOString()
  });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Sunucu http://localhost:${PORT} adresinde calisiyor.`);
  });
}

module.exports = { app, server, io };
