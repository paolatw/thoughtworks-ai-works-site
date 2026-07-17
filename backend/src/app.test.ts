import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import * as admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { SignJWT } from 'jose';
import app from './app';

const TEST_SECRET = 'test-session-token-secret';
const testJwtSecret = new TextEncoder().encode(TEST_SECRET);

async function makeTestToken(sessionId: string, expiresIn = '12m') {
  return new SignJWT({ sessionId })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime(expiresIn)
    .setIssuedAt()
    .sign(testJwtSecret);
}

// Uses Application Default Credentials — run `gcloud auth application-default login` locally.
// projectId must be explicit locally; on Cloud Run it is auto-detected from the metadata server.
if (!admin.apps.length) {
  admin.initializeApp({ projectId: 'cxpd-misc-ac75' });
}
const db = getFirestore(admin.app(), 'ai-works-conversations');

const TEST_PREFIX = `integration-test-${Date.now()}`;

beforeAll(() => {
  process.env.SESSION_TOKEN_SECRET = TEST_SECRET;
});

afterAll(async () => {
  delete process.env.SESSION_TOKEN_SECRET;
  const snap = await db.collection('conversations')
    .where('sessionId', '>=', TEST_PREFIX)
    .where('sessionId', '<', TEST_PREFIX + '￿')
    .get();
  await Promise.all(snap.docs.map(d => d.ref.delete()));
});

describe('GET /session-token', () => {
  it('returns a token for a valid sessionId', async () => {
    const res = await request(app)
      .get('/session-token?sessionId=test-session-123')
      .expect(200);
    expect(res.body).toHaveProperty('token');
    expect(typeof res.body.token).toBe('string');
  });

  it('returns 400 when sessionId is missing', async () => {
    const res = await request(app).get('/session-token').expect(400);
    expect(res.body).toHaveProperty('error');
  });
});

describe('POST /conversations', () => {
  it('returns 201 and persists the conversation to Firestore', async () => {
    const sessionId = `${TEST_PREFIX}-valid`;
    const startedAt = Date.now() - 60_000;
    const endedAt = Date.now();
    const token = await makeTestToken(sessionId);

    const res = await request(app)
      .post('/conversations')
      .set('Authorization', `Bearer ${token}`)
      .send({ sessionId, startedAt, endedAt, turnCount: 4 })
      .expect(201);

    expect(res.body).toHaveProperty('id');

    const doc = await db.collection('conversations').doc(res.body.id).get();
    expect(doc.exists).toBe(true);
    expect(doc.data()?.sessionId).toBe(sessionId);
    expect(doc.data()?.turnCount).toBe(4);
    expect(doc.data()?.startedAt.toDate().getTime()).toBe(startedAt);
    expect(doc.data()?.endedAt.toDate().getTime()).toBe(endedAt);
  });

  it('returns 401 when Authorization header is missing', async () => {
    const res = await request(app)
      .post('/conversations')
      .send({ sessionId: `${TEST_PREFIX}-noauth`, startedAt: Date.now(), endedAt: Date.now(), turnCount: 1 })
      .expect(401);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 401 when token is invalid', async () => {
    const res = await request(app)
      .post('/conversations')
      .set('Authorization', 'Bearer not-a-valid-jwt')
      .send({ sessionId: `${TEST_PREFIX}-badtoken`, startedAt: Date.now(), endedAt: Date.now(), turnCount: 1 })
      .expect(401);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 401 when token sessionId does not match body sessionId', async () => {
    const token = await makeTestToken('some-other-session-id');
    const res = await request(app)
      .post('/conversations')
      .set('Authorization', `Bearer ${token}`)
      .send({ sessionId: `${TEST_PREFIX}-mismatch`, startedAt: Date.now(), endedAt: Date.now(), turnCount: 1 })
      .expect(401);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 400 when sessionId is missing', async () => {
    const token = await makeTestToken('placeholder');
    const res = await request(app)
      .post('/conversations')
      .set('Authorization', `Bearer ${token}`)
      .send({ startedAt: Date.now(), endedAt: Date.now(), turnCount: 1 })
      .expect(400);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 400 when turnCount is negative', async () => {
    const sessionId = `${TEST_PREFIX}-neg`;
    const token = await makeTestToken(sessionId);
    const res = await request(app)
      .post('/conversations')
      .set('Authorization', `Bearer ${token}`)
      .send({ sessionId, startedAt: Date.now(), endedAt: Date.now(), turnCount: -1 })
      .expect(400);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 400 when turnCount is not an integer', async () => {
    const sessionId = `${TEST_PREFIX}-float`;
    const token = await makeTestToken(sessionId);
    const res = await request(app)
      .post('/conversations')
      .set('Authorization', `Bearer ${token}`)
      .send({ sessionId, startedAt: Date.now(), endedAt: Date.now(), turnCount: 1.5 })
      .expect(400);
    expect(res.body).toHaveProperty('error');
  });
});

describe('GET /health', () => {
  it('returns ok', async () => {
    const res = await request(app).get('/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
