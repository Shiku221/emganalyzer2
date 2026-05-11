// ============================================
// Hot-path EMG ingest (survives Vercel/serverless load)
//
// Problems this fixes:
// - One Postgres row per live sample + COUNT + DELETE storm
// - findFirst() + INSERT per sample during recording
// - Exhausting DB connections and serverless concurrency
//
// Recording samples are written with createMany inside the same /api/sensor-data
// request that receives them. In-memory batching across requests does not work on
// serverless because POST handlers may run on different instances than Stop.
//
// Caveat: the live ring is per Node instance (lambda). Under heavy scale,
// different GET/POST invocations may briefly disagree until warm.
// ============================================

import type { SensorData } from '@/lib/types';
import prisma from '@/lib/prisma';

const MAX_LIVE = 500;
const SESSION_LOOKUP_COOLDOWN_MS = 3000;

type G = typeof globalThis & {
  __emgLiveRing?: SensorData[];
  __emgRecordSessionId?: string | null;
  __emgSessionLookupAt?: number;
};

const g = globalThis as G;

function liveRing(): SensorData[] {
  if (!g.__emgLiveRing) g.__emgLiveRing = [];
  return g.__emgLiveRing;
}

export function pushLiveSample(sample: SensorData): void {
  const ring = liveRing();
  ring.push(sample);
  while (ring.length > MAX_LIVE) ring.shift();
}

export function getLiveHistory(limit: number): SensorData[] {
  const ring = liveRing();
  if (ring.length === 0) return [];
  return ring.slice(-Math.min(limit, ring.length));
}

export function getLatestLive(): SensorData | null {
  const ring = liveRing();
  return ring.length ? ring[ring.length - 1] : null;
}

export function setRecordingSessionId(sessionId: string | null): void {
  g.__emgRecordSessionId = sessionId;
}

export function getRecordingSessionIdCached(): string | null {
  return g.__emgRecordSessionId ?? null;
}

async function resolveRecordingSessionId(): Promise<string | null> {
  if (g.__emgRecordSessionId) return g.__emgRecordSessionId;
  const now = Date.now();
  if (g.__emgSessionLookupAt && now - g.__emgSessionLookupAt < SESSION_LOOKUP_COOLDOWN_MS) {
    return null;
  }
  g.__emgSessionLookupAt = now;
  const row = await prisma.activeRecording.findFirst();
  if (row) {
    g.__emgRecordSessionId = row.sessionId;
    return row.sessionId;
  }
  return null;
}

/** Queue sample for persisted session; INSERT in this request (serverless-safe). */
export async function enqueueRecordingSample(emg: number, timestampMs: number): Promise<void> {
  await enqueueBatchRecordingSamples([{ emg, timestampMs }]);
}

/** Enqueue multiple samples at once (batched ESP32 POST); persists immediately. */
export async function enqueueBatchRecordingSamples(
  samples: { emg: number; timestampMs: number }[]
): Promise<void> {
  if (samples.length === 0) return;
  const sessionId = await resolveRecordingSessionId();
  if (!sessionId) return;

  await prisma.sensorData.createMany({
    data: samples.map((s) => ({
      sessionId,
      emg: s.emg,
      timestamp: new Date(s.timestampMs),
    })),
    skipDuplicates: true,
  });
}

/** Legacy hook after Stop; recording rows are already persisted per ingest request. */
export async function flushRecordingBatch(_force: boolean): Promise<void> {
  /* no-op */
}
