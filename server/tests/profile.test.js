import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';

describe('PATCH /api/users/me/profile', () => {
  const email = `profile_${Date.now()}@nexai.test`;
  const password = 'StrongPassword123!';
  let accessToken = '';

  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({ email });
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ email, password });
    accessToken = reg.body.data.accessToken;
  });

  afterAll(async () => {
    await User.deleteMany({ email });
    await disconnectDB();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app)
      .patch('/api/users/me/profile')
      .send({ name: 'Test User' });
    expect(res.status).toBe(401);
  });

  it('rejects empty or whitespace-only name with 400', async () => {
    const res = await request(app)
      .patch('/api/users/me/profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: '   ' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('updates and persists trimmed display name without exposing passwordHash', async () => {
    const res = await request(app)
      .patch('/api/users/me/profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: '  Shivam Garade  ' });

    expect(res.status).toBe(200);
    expect(res.body.data.user.name).toBe('Shivam Garade');
    expect(res.body.data.user).not.toHaveProperty('passwordHash');

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.name).toBe('Shivam Garade');
  });
});
