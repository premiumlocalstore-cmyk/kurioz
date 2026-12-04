import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  type FieldValue,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { AgeRangeOption } from './pointsSystem';

export interface FirestoreReaderProfilePayload {
  uid: string;
  email: string;
  displayName?: string | null;
  anonymousIds: string[];
  ageRange?: AgeRangeOption | null;
  consentVersion?: string | null;
  consentAt?: string | null;
  points: number;
  streakShields: number;
  currentStreak: number;
  longestStreak: number;
  savedIds: string[];
  ownedBadges: string[];
  ownedAccessories: string[];
  createdAt?: FieldValue | unknown;
  updatedAt?: FieldValue | unknown;
}

export async function syncReaderProfileToFirestore(
  uid: string,
  payload: Omit<FirestoreReaderProfilePayload, 'uid' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  const sanitizedBase = {
    uid: uid.slice(0, 128),
    email: payload.email.slice(0, 160),
    displayName: payload.displayName ? payload.displayName.slice(0, 120) : null,
    anonymousIds: payload.anonymousIds.slice(0, 20),
    ageRange: payload.ageRange ?? null,
    consentVersion: payload.consentVersion ? payload.consentVersion.slice(0, 40) : null,
    consentAt: payload.consentAt ? payload.consentAt.slice(0, 64) : null,
    points: Math.max(0, Math.min(1_000_000, Math.round(payload.points))),
    streakShields: Math.max(0, Math.min(100, Math.round(payload.streakShields))),
    currentStreak: Math.max(0, Math.min(10_000, Math.round(payload.currentStreak))),
    longestStreak: Math.max(0, Math.min(10_000, Math.round(payload.longestStreak))),
    savedIds: payload.savedIds.slice(0, 200),
    ownedBadges: payload.ownedBadges.slice(0, 20),
    ownedAccessories: payload.ownedAccessories.slice(0, 20),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...sanitizedBase,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = existingSnap.data();
      await setDoc(ref, {
        ...sanitizedBase,
        createdAt: existingData.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteReaderProfileFromFirestore(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
