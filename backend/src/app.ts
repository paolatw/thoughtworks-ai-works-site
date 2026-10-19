import express, { Request, Response } from 'express';
import cors from 'cors';
import { SignJWT, jwtVerify } from 'jose';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from './firestore';

const app = express();

const DEFAULT_ORIGINS = [
  'https://thoughtworks.com',
  'https://www.thoughtworks.com',
  'https://cdnstage.thoughtworks.com',
  'https://8us57fgq.sites.mobeus.ai',
  'https://4uffedvx.sites.mobeus.ai',
  'http://localhost:3000',
];
const allowedOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map(s => s.trim()).filter(Boolean)
  : DEFAULT_ORIGINS;

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) callback(null, true);
    else callback(new Error('Not allowed by CORS'));
  },
}));
app.use(express.json());
app.use(express.text({ type: 'text/plain' }));

const getJwtSecret = () => new TextEncoder().encode(process.env.SESSION_TOKEN_SECRET ?? 'dev-secret');

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

app.get('/session-token', async (req: Request, res: Response) => {
  const { sessionId } = req.query;
  if (!sessionId || typeof sessionId !== 'string') {
    res.status(400).json({ error: 'sessionId is required' });
    return;
  }
  const token = await new SignJWT({ sessionId })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('12m')
    .setIssuedAt()
    .sign(getJwtSecret());
  res.json({ token });
});

app.post('/conversations', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch {
      res.status(400).json({ error: 'Invalid JSON' });
      return;
    }
  }
  const { sessionId, startedAt, endedAt, turnCount, transcripts } = body;

  if (!sessionId || typeof sessionId !== 'string') {
    res.status(400).json({ error: 'sessionId is required' });
    return;
  }
  if (typeof turnCount !== 'number' || !Number.isInteger(turnCount) || turnCount < 0) {
    res.status(400).json({ error: 'turnCount must be a non-negative integer' });
    return;
  }

  try {
    const { payload } = await jwtVerify(authHeader.slice(7), getJwtSecret());
    if (payload.sessionId !== sessionId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
  } catch {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  try {
    const db = getDb();
    const expireAt = new Date();
    expireAt.setMonth(expireAt.getMonth() + 6);

    const doc = await db.collection('conversations').add({
      sessionId,
      startedAt: typeof startedAt === 'number' ? new Date(startedAt) : FieldValue.serverTimestamp(),
      endedAt: typeof endedAt === 'number' ? new Date(endedAt) : FieldValue.serverTimestamp(),
      turnCount,
      transcripts: Array.isArray(transcripts) ? transcripts : [],
      createdAt: FieldValue.serverTimestamp(),
      expireAt,
    });

    res.status(201).json({ id: doc.id });
  } catch (err) {
    console.error('Firestore write failed:', err);
    res.status(500).json({ error: 'Failed to save conversation' });
  }
});

export default app;
