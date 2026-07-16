import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import * as admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import app from './app';

const TEST_API_KEY = 'test-key-12345';

// Uses Application Default Credentials — run `gcloud auth application-default login` locally.
// projectId must be explicit locally; on Cloud Run it is auto-detected from the metadata server.
if (!admin.apps.length) {
  admin.initializeApp({ projectId: 'cxpd-misc-ac75' });
}
const db = getFirestore(admin.app(), 'ai-works-conversations');

const TEST_PREFIX = `integration-test-${Date.now()}`;

beforeAll(() => {
  process.env.CONVERSATION_API_KEY = TEST_API_KEY;
});

afterAll(async () => {
  delete process.env.CONVERSATION_API_KEY;
  const snap = await db.collection('conversations')
    .where('sessionId', '>=', TEST_PREFIX)
    .where('sessionId', '<', TEST_PREFIX + '￿')
    .get();
  await Promise.all(snap.docs.map(d => d.ref.delete()));
});

describe('POST /conversations', () => {
  it('returns 201 and persists the conversation to Firestore', async () => {
    const sessionId = `${TEST_PREFIX}-valid`;
    const startedAt = Date.now() - 60_000;
    const endedAt = Date.now();

    const res = await request(app)
      .post(`/conversations?key=${TEST_API_KEY}`)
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

  it('returns 401 when API key is missing', async () => {
    const res = await request(app)
      .post('/conversations')
      .send({ sessionId: `${TEST_PREFIX}-nokey`, startedAt: Date.now(), endedAt: Date.now(), turnCount: 1 })
      .expect(401);

    expect(res.body).toHaveProperty('error');
  });

  it('returns 401 when API key is wrong', async () => {
    const res = await request(app)
      .post('/conversations?key=wrong-key')
      .send({ sessionId: `${TEST_PREFIX}-wrongkey`, startedAt: Date.now(), endedAt: Date.now(), turnCount: 1 })
      .expect(401);

    expect(res.body).toHaveProperty('error');
  });

  it('returns 400 when sessionId is missing', async () => {
    const res = await request(app)
      .post(`/conversations?key=${TEST_API_KEY}`)
      .send({ startedAt: Date.now(), endedAt: Date.now(), turnCount: 1 })
      .expect(400);

    expect(res.body).toHaveProperty('error');
  });

  it('returns 400 when turnCount is negative', async () => {
    const res = await request(app)
      .post(`/conversations?key=${TEST_API_KEY}`)
      .send({ sessionId: `${TEST_PREFIX}-bad`, startedAt: Date.now(), endedAt: Date.now(), turnCount: -1 })
      .expect(400);

    expect(res.body).toHaveProperty('error');
  });

  it('returns 400 when turnCount is not an integer', async () => {
    const res = await request(app)
      .post(`/conversations?key=${TEST_API_KEY}`)
      .send({ sessionId: `${TEST_PREFIX}-bad2`, startedAt: Date.now(), endedAt: Date.now(), turnCount: 1.5 })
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
