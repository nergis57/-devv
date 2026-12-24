
const request = require('supertest');
const { app, server, io } = require('../src/server');

afterAll((done) => {
  if (io) {
    io.close();
  }
  if (server && server.listening) {
    server.close(done);
  } else {
    done();
  }
});

describe('api testleri', () => {
  test('health 200', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('eksik kayit 400', async () => {
    const res = await request(app).post('/api/auth/register').send({});
    expect(res.status).toBe(400);
  });

  test('eksik giris 400', async () => {
    const res = await request(app).post('/api/auth/login').send({});
    expect(res.status).toBe(400);
  });

  test('yetkisiz kitap ekleme engeli', async () => {
    const res = await request(app).post('/api/books').send({ baslik: 'deneme' });
    expect([401, 403]).toContain(res.status);
  });

  test('olmayan kitap 404', async () => {
    const res = await request(app).get('/api/books/999999');
    expect([400, 404]).toContain(res.status);
  });
});
