import express, { Request, Response } from 'express';
import cors from 'cors';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from './firestore';

const app = express();

app.use(cors());
app.use(express.json());
// Accept text/plain so sendBeacon (used on page unload) avoids CORS preflight
app.use(express.text({ type: 'text/plain' }));

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

app.post('/conversations', async (req: Request, res: Response) => {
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
