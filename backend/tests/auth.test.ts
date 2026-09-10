import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, auth, createUser, resetDatabase, TEST_PASSWORD } from './helpers';
import { prisma } from '../src/lib/prisma';

describe('Authentication', () => {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('registration', () => {
    it('creates an account and returns tokens', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Ada Lovelace', email: 'ada@test.local', password: TEST_PASSWORD })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user.email).toBe('ada@test.local');
      expect(response.body.data.accessToken).toBeTruthy();
      expect(response.body.data.refreshToken).toBeTruthy();
    });

    it('never returns the password hash', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Ada Lovelace', email: 'ada@test.local', password: TEST_PASSWORD })
        .expect(201);

      expect(response.body.data.user.passwordHash).toBeUndefined();
      expect(JSON.stringify(response.body)).not.toContain(TEST_PASSWORD);
    });

    it('stores the password as a bcrypt hash, never in plaintext', async () => {
      await createUser('ada@test.local');
      const user = await prisma.user.findUnique({ where: { email: 'ada@test.local' } });

      expect(user?.passwordHash).not.toBe(TEST_PASSWORD);
      expect(user?.passwordHash).toMatch(/^\$2[aby]\$\d{2}\$/);
    });

    it('rejects a duplicate email with 409', async () => {
      await createUser('ada@test.local');
      await request(app)
        .post('/api/auth/register')
        .send({ name: 'Someone Else', email: 'ada@test.local', password: TEST_PASSWORD })
        .expect(409);
    });

    it.each([
      ['not-an-email', 'nope', TEST_PASSWORD],
      ['a weak password', 'weak@test.local', 'short'],
      ['a password with no digit', 'nodigit@test.local', 'PasswordOnly'],
    ])('rejects %s with 422 and field errors', async (_label, email, password) => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Test User', email, password })
        .expect(422);

      expect(response.body.success).toBe(false);
      expect(response.body.errors.length).toBeGreaterThan(0);
    });
  });

  describe('login', () => {
    beforeEach(async () => {
      await createUser('ada@test.local', 'Ada Lovelace');
    });

    it('signs in with correct credentials', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: 'ada@test.local', password: TEST_PASSWORD })
        .expect(200);

      expect(response.body.data.accessToken).toBeTruthy();
    });

    it('rejects a wrong password with 401', async () => {
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'ada@test.local', password: 'WrongPassword1' })
        .expect(401);
    });

    it('gives the same message for unknown email and wrong password', async () => {
      const unknown = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@test.local', password: TEST_PASSWORD })
        .expect(401);

      const wrong = await request(app)
        .post('/api/auth/login')
        .send({ email: 'ada@test.local', password: 'WrongPassword1' })
        .expect(401);

      // Identical wording keeps the endpoint from confirming which emails exist.
      expect(unknown.body.message).toBe(wrong.body.message);
    });
  });

  describe('protected routes', () => {
    it('rejects a request with no token', async () => {
      await request(app).get('/api/auth/me').expect(401);
    });

    it('rejects a malformed token', async () => {
      await request(app).get('/api/auth/me').set(...auth('not-a-real-token')).expect(401);
    });

    it('returns the current user for a valid token', async () => {
      const user = await createUser('ada@test.local', 'Ada Lovelace');
      const response = await request(app)
        .get('/api/auth/me')
        .set(...auth(user.accessToken))
        .expect(200);

      expect(response.body.data.email).toBe('ada@test.local');
    });
  });

  describe('refresh tokens', () => {
    it('exchanges a refresh token for a new access token', async () => {
      const user = await createUser('ada@test.local');
      const response = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: user.refreshToken })
        .expect(200);

      expect(response.body.data.accessToken).toBeTruthy();
    });

    it('rotates the token so the old one cannot be reused', async () => {
      const user = await createUser('ada@test.local');
      await request(app).post('/api/auth/refresh').send({ refreshToken: user.refreshToken }).expect(200);
      // Second use of the same token must fail: this is replay protection.
      await request(app).post('/api/auth/refresh').send({ refreshToken: user.refreshToken }).expect(401);
    });

    it('stores refresh tokens hashed rather than in plaintext', async () => {
      const user = await createUser('ada@test.local');
      const stored = await prisma.refreshToken.findFirst({ where: { userId: user.id } });

      expect(stored?.tokenHash).not.toBe(user.refreshToken);
      expect(stored?.tokenHash).toHaveLength(64);
    });

    it('rejects a refresh token after logout', async () => {
      const user = await createUser('ada@test.local');
      await request(app).post('/api/auth/logout').send({ refreshToken: user.refreshToken }).expect(200);
      await request(app).post('/api/auth/refresh').send({ refreshToken: user.refreshToken }).expect(401);
    });
  });

  describe('profile and password', () => {
    it('updates the profile', async () => {
      const user = await createUser('ada@test.local');
      const response = await request(app)
        .patch('/api/auth/me')
        .set(...auth(user.accessToken))
        .send({ name: 'Ada King', jobTitle: 'Mathematician' })
        .expect(200);

      expect(response.body.data.name).toBe('Ada King');
      expect(response.body.data.jobTitle).toBe('Mathematician');
    });

    it('changes the password and lets the user sign in with the new one', async () => {
      const user = await createUser('ada@test.local');
      await request(app)
        .patch('/api/auth/change-password')
        .set(...auth(user.accessToken))
        .send({ currentPassword: TEST_PASSWORD, newPassword: 'BrandNewPass9' })
        .expect(200);

      await request(app)
        .post('/api/auth/login')
        .send({ email: 'ada@test.local', password: 'BrandNewPass9' })
        .expect(200);
    });

    it('rejects a password change with the wrong current password', async () => {
      const user = await createUser('ada@test.local');
      await request(app)
        .patch('/api/auth/change-password')
        .set(...auth(user.accessToken))
        .send({ currentPassword: 'NotMyPassword1', newPassword: 'BrandNewPass9' })
        .expect(400);
    });

    it('revokes existing sessions after a password change', async () => {
      const user = await createUser('ada@test.local');
      await request(app)
        .patch('/api/auth/change-password')
        .set(...auth(user.accessToken))
        .send({ currentPassword: TEST_PASSWORD, newPassword: 'BrandNewPass9' })
        .expect(200);

      await request(app).post('/api/auth/refresh').send({ refreshToken: user.refreshToken }).expect(401);
    });
  });
});
