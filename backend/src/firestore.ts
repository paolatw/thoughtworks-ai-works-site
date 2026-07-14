import * as admin from 'firebase-admin';
import { getFirestore, Firestore } from 'firebase-admin/firestore';

let db: Firestore | null = null;

export function getDb(): Firestore {
  if (db) return db;

  // On Cloud Run the service account assigned to the service is picked up
  // automatically via Application Default Credentials — no key file needed.
  const app = admin.apps.length ? admin.app() : admin.initializeApp();

  db = getFirestore(app, 'ai-works-conversations');
  return db;
}
