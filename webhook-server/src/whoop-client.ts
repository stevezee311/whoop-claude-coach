// Whoop API v2 client
import { getAccessToken } from "./oauth";
import type { Recovery, Sleep, Cycle, Workout } from "./types";

const API_BASE = "https://api.prod.whoop.com/developer/v2";

async function apiFetch<T>(path: string): Promise<T> {
  const token = await getAccessToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Whoop API ${path} failed: ${res.status} ${text}`);
  }
  return (await res.json()) as T;
}

// ----- Recovery -----
export async function getRecoveryByCycle(cycleId: number): Promise<Recovery> {
  return apiFetch<Recovery>(`/cycle/${cycleId}/recovery`);
}

export async function getRecoveries(params?: {
  start?: string;
  end?: string;
  limit?: number;
}): Promise<{ records: Recovery[]; next_token?: string }> {
  const q = new URLSearchParams();
  if (params?.start) q.set("start", params.start);
  if (params?.end) q.set("end", params.end);
  q.set("limit", String(params?.limit ?? 10));
  return apiFetch(`/recovery?${q}`);
}

// ----- Sleep -----
export async function getSleepById(id: string): Promise<Sleep> {
  return apiFetch<Sleep>(`/activity/sleep/${id}`);
}

export async function getSleeps(params?: {
  start?: string;
  end?: string;
  limit?: number;
}): Promise<{ records: Sleep[]; next_token?: string }> {
  const q = new URLSearchParams();
  if (params?.start) q.set("start", params.start);
  if (params?.end) q.set("end", params.end);
  q.set("limit", String(params?.limit ?? 10));
  return apiFetch(`/activity/sleep?${q}`);
}

// ----- Cycle (Strain) -----
export async function getCycleById(id: number): Promise<Cycle> {
  return apiFetch<Cycle>(`/cycle/${id}`);
}

export async function getCycles(params?: {
  start?: string;
  end?: string;
  limit?: number;
}): Promise<{ records: Cycle[]; next_token?: string }> {
  const q = new URLSearchParams();
  if (params?.start) q.set("start", params.start);
  if (params?.end) q.set("end", params.end);
  q.set("limit", String(params?.limit ?? 10));
  return apiFetch(`/cycle?${q}`);
}

// ----- Workout -----
export async function getWorkoutById(id: string): Promise<Workout> {
  return apiFetch<Workout>(`/activity/workout/${id}`);
}

export async function getWorkouts(params?: {
  start?: string;
  end?: string;
  limit?: number;
}): Promise<{ records: Workout[]; next_token?: string }> {
  const q = new URLSearchParams();
  if (params?.start) q.set("start", params.start);
  if (params?.end) q.set("end", params.end);
  q.set("limit", String(params?.limit ?? 10));
  return apiFetch(`/activity/workout?${q}`);
}

// ----- Aggregate: 一键拿今天的全家桶 -----
export interface DailyBundle {
  date: string; // ISO date (YYYY-MM-DD)
  cycle?: Cycle;
  recovery?: Recovery;
  sleep?: Sleep;
  workouts: Workout[];
}

export async function getDailyBundle(isoDate: string): Promise<DailyBundle> {
  const dayStart = `${isoDate}T00:00:00.000Z`;
  const dayEnd = `${isoDate}T23:59:59.999Z`;

  const [cyclesRes, sleepsRes, workoutsRes] = await Promise.all([
    getCycles({ start: dayStart, end: dayEnd, limit: 5 }),
    getSleeps({ start: dayStart, end: dayEnd, limit: 5 }),
    getWorkouts({ start: dayStart, end: dayEnd, limit: 25 }),
  ]);

  const cycle = cyclesRes.records[0];
  let recovery: Recovery | undefined;
  if (cycle) {
    try {
      recovery = await getRecoveryByCycle(cycle.id);
    } catch (e) {
      console.warn(`[api] No recovery for cycle ${cycle.id}:`, e);
    }
  }

  // 昨晚的"主睡眠"（非 nap）
  const mainSleep = sleepsRes.records.find((s) => !s.nap) ?? sleepsRes.records[0];

  return {
    date: isoDate,
    cycle,
    recovery,
    sleep: mainSleep,
    workouts: workoutsRes.records.filter((w) => w.score_state === "SCORED"),
  };
}
