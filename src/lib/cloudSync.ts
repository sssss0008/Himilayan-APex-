import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { MedalTier } from '../data/nepalCities';
import type { AiDifficulty } from '../game/RacingEngine';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';

export interface CloudLeaderboardEntry {
  id: string;
  uid: string;
  displayName: string;
  stageId: string;
  originName: string;
  destName: string;
  bikeId: string;
  bikeName: string;
  primaryColor: string;
  timeSec: number;
  topSpeedKmh: number;
  position: number;
  medal: MedalTier;
  difficulty: AiDifficulty;
}

export interface CloudPublicRider {
  uid: string;
  displayName: string;
  bikeName: string;
  primaryColor: string;
  totalWins: number;
  bestTopSpeedKmh: number;
}

function sanitizeText(raw: string, fallback: string, maxLen = 64): string {
  const cleaned = raw.trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96);
}

function sanitizeHex(raw: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#a92d22';
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutRider(): Promise<void> {
  await signOut(auth);
}

export async function syncRaceToCloud(params: {
  user: User;
  stageId: string;
  originName: string;
  destName: string;
  bikeId: string;
  bikeName: string;
  primaryColor: string;
  timeSec: number;
  topSpeedKmh: number;
  position: number;
  medal: MedalTier;
  difficulty: AiDifficulty;
  localCredits: number;
}): Promise<{ newBest: boolean }> {
  const uid = params.user.uid;
  const email = params.user.email || '';
  if (!uid || !email || !params.user.emailVerified) {
    return { newBest: false };
  }

  const displayName = sanitizeText(
    params.user.displayName || email.split('@')[0] || 'Nepal Rider',
    'Nepal Rider',
    64
  );
  const safeStageId = sanitizeId(params.stageId);
  const safeBikeId = sanitizeId(params.bikeId);
  const safeColor = sanitizeHex(params.primaryColor);
  const clampedTime = Math.max(1, Math.min(3599, Number(params.timeSec.toFixed(2))));
  const clampedSpeed = Math.max(0, Math.min(500, Math.round(params.topSpeedKmh)));
  const clampedPos = Math.max(1, Math.min(4, Math.round(params.position)));
  const clampedCredits = Math.max(0, Math.min(10000000, Math.round(params.localCredits)));

  // 1) Update Private Rider Profile
  const privatePath = `riders/${uid}`;
  let nextWins = clampedPos === 1 ? 1 : 0;
  let nextBestSpeed = clampedSpeed;
  try {
    const pRef = doc(db, 'riders', uid);
    const snap = await getDoc(pRef);
    if (snap.exists()) {
      const data = snap.data();
      nextWins = Math.min(100000, Number(data.totalWins ?? 0) + (clampedPos === 1 ? 1 : 0));
      const nextRaces = Math.min(500000, Number(data.totalRaces ?? 0) + 1);
      nextBestSpeed = Math.max(clampedSpeed, Number(data.bestTopSpeedKmh ?? 0));
      await updateDoc(pRef, {
        displayName,
        credits: Math.max(clampedCredits, Number(data.credits ?? 0)),
        totalWins: nextWins,
        totalRaces: nextRaces,
        bestTopSpeedKmh: nextBestSpeed,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(pRef, {
        uid,
        email,
        displayName,
        credits: clampedCredits,
        totalWins: nextWins,
        totalRaces: 1,
        bestTopSpeedKmh: nextBestSpeed,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, privatePath);
  }

  // 2) Update Public Non-PII Rider Card
  const publicPath = `publicRiders/${uid}`;
  try {
    const pubRef = doc(db, 'publicRiders', uid);
    const pubSnap = await getDoc(pubRef);
    const payload = {
      uid,
      displayName,
      bikeName: sanitizeText(params.bikeName, 'Rally Bike', 64),
      primaryColor: safeColor,
      totalWins: nextWins,
      bestTopSpeedKmh: nextBestSpeed,
      visibility: 'public',
      updatedAt: serverTimestamp(),
    };
    if (pubSnap.exists()) {
      await updateDoc(pubRef, {
        displayName: payload.displayName,
        bikeName: payload.bikeName,
        primaryColor: payload.primaryColor,
        totalWins: payload.totalWins,
        bestTopSpeedKmh: payload.bestTopSpeedKmh,
        visibility: payload.visibility,
        updatedAt: payload.updatedAt,
      });
    } else {
      await setDoc(pubRef, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, publicPath);
  }

  // 3) Upsert Personal Best Stage Leaderboard Entry keyed by {stageId}__{uid}
  const entryId = `${safeStageId}__${uid}`;
  const entryPath = `leaderboard/${entryId}`;
  try {
    const eRef = doc(db, 'leaderboard', entryId);
    const eSnap = await getDoc(eRef);
    if (eSnap.exists()) {
      const existingTime = Number(eSnap.data().timeSec ?? 9999);
      if (clampedTime < existingTime) {
        await updateDoc(eRef, {
          displayName,
          bikeId: safeBikeId,
          bikeName: sanitizeText(params.bikeName, 'Rally Bike', 64),
          primaryColor: safeColor,
          timeSec: clampedTime,
          topSpeedKmh: clampedSpeed,
          position: clampedPos,
          medal: params.medal,
          difficulty: params.difficulty,
          visibility: 'public',
          updatedAt: serverTimestamp(),
        });
        return { newBest: true };
      }
      return { newBest: false };
    } else {
      await setDoc(eRef, {
        uid,
        displayName,
        stageId: safeStageId,
        originName: sanitizeText(params.originName, 'Start', 64),
        destName: sanitizeText(params.destName, 'Finish', 64),
        bikeId: safeBikeId,
        bikeName: sanitizeText(params.bikeName, 'Rally Bike', 64),
        primaryColor: safeColor,
        timeSec: clampedTime,
        topSpeedKmh: clampedSpeed,
        position: clampedPos,
        medal: params.medal,
        difficulty: params.difficulty,
        visibility: 'public',
        updatedAt: serverTimestamp(),
      });
      return { newBest: true };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, entryPath);
  }
}

export async function fetchStageLeaderboard(
  stageId: string
): Promise<CloudLeaderboardEntry[]> {
  if (!auth.currentUser) return [];
  const safeStageId = sanitizeId(stageId);
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      where('stageId', '==', safeStageId),
      where('visibility', '==', 'public'),
      orderBy('timeSec', 'asc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid ?? ''),
        displayName: String(data.displayName ?? 'Rider'),
        stageId: String(data.stageId ?? safeStageId),
        originName: String(data.originName ?? ''),
        destName: String(data.destName ?? ''),
        bikeId: String(data.bikeId ?? ''),
        bikeName: String(data.bikeName ?? ''),
        primaryColor: String(data.primaryColor ?? '#a92d22'),
        timeSec: Number(data.timeSec ?? 999),
        topSpeedKmh: Number(data.topSpeedKmh ?? 0),
        position: Number(data.position ?? 4),
        medal: (data.medal ?? 'none') as MedalTier,
        difficulty: (data.difficulty ?? 'pro') as AiDifficulty,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchTopRiders(): Promise<CloudPublicRider[]> {
  if (!auth.currentUser) return [];
  const path = 'publicRiders';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      orderBy('totalWins', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid ?? d.id),
        displayName: String(data.displayName ?? 'Rider'),
        bikeName: String(data.bikeName ?? 'Rally Bike'),
        primaryColor: String(data.primaryColor ?? '#a92d22'),
        totalWins: Number(data.totalWins ?? 0),
        bestTopSpeedKmh: Number(data.bestTopSpeedKmh ?? 0),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
