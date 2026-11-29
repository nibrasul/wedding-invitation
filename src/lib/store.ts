import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';

export type TrackEventType =
  | 'page_view'
  | 'scratch_reveal'
  | 'music_play'
  | 'map_click'
  | 'qr_click'
  | 'rsvp_submit';

export type RsvpStatus = 'attending' | 'maybe' | 'declined';

export interface TrackEvent {
  id: string;
  type: TrackEventType;
  visitorId: string;
  device: 'Mobile' | 'Tablet' | 'Desktop';
  referrer: string;
  path: string;
  timestamp: string;
}

export interface RsvpEntry {
  id: string;
  name: string;
  contact: string;
  status: RsvpStatus;
  guestsCount: number;
  message: string;
  visitorId?: string;
  createdAt: string;
}

interface StoreData {
  events: TrackEvent[];
  rsvps: RsvpEntry[];
}

const DEFAULT_DATA: StoreData = {
  events: [],
  rsvps: [],
};

const STORE_KEY = 'nikkah_invitation_store';

function getRedisConfig(): { url: string; token: string } | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  if (url && token) {
    return { url: url.replace(/\/+$/, ''), token };
  }
  return null;
}

function getStorePath(): string {
  // Vercel serverless filesystem (/var/task) is read-only; /tmp is writable.
  const baseDir = process.env.VERCEL
    ? path.join('/tmp', 'nikkah-invitation-data')
    : path.join(process.cwd(), 'data');
  return path.join(baseDir, 'store.json');
}

let writeQueue: Promise<void> = Promise.resolve();

async function ensureStoreFile(storePath: string): Promise<void> {
  await fs.mkdir(path.dirname(storePath), { recursive: true });
  try {
    await fs.access(storePath);
  } catch {
    await fs.writeFile(storePath, JSON.stringify(DEFAULT_DATA, null, 2), 'utf8');
  }
}

function normalizeStore(parsed: Partial<StoreData> | null | undefined): StoreData {
  return {
    events: Array.isArray(parsed?.events) ? parsed.events : [],
    rsvps: Array.isArray(parsed?.rsvps) ? parsed.rsvps : [],
  };
}

export async function readStore(): Promise<StoreData> {
  const redis = getRedisConfig();
  if (redis) {
    try {
      const res = await fetch(`${redis.url}/get/${STORE_KEY}`, {
        headers: { Authorization: `Bearer ${redis.token}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const body = (await res.json()) as { result?: string | null };
        if (body.result) {
          return normalizeStore(JSON.parse(body.result) as Partial<StoreData>);
        }
      }
    } catch {
      // Fall through to empty default if Redis read fails
    }
    return { events: [], rsvps: [] };
  }

  const storePath = getStorePath();
  try {
    await ensureStoreFile(storePath);
    const raw = await fs.readFile(storePath, 'utf8');
    return normalizeStore(JSON.parse(raw) as Partial<StoreData>);
  } catch {
    return { events: [], rsvps: [] };
  }
}

async function writeStoreData(data: StoreData): Promise<void> {
  const redis = getRedisConfig();
  if (redis) {
    const res = await fetch(`${redis.url}/set/${STORE_KEY}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redis.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(JSON.stringify(data)),
    });
    if (!res.ok) {
      throw new Error(`Redis write failed with status ${res.status}`);
    }
    return;
  }

  const storePath = getStorePath();
  await ensureStoreFile(storePath);
  await fs.writeFile(storePath, JSON.stringify(data, null, 2), 'utf8');
}

async function mutateStore(mutator: (data: StoreData) => StoreData | void): Promise<StoreData> {
  const run = async () => {
    const data = await readStore();
    const result = mutator(data) || data;
    await writeStoreData(result);
    return result;
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export async function recordEvent(input: Omit<TrackEvent, 'id' | 'timestamp'>): Promise<TrackEvent> {
  const event: TrackEvent = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    ...input,
  };

  await mutateStore((data) => {
    data.events.push(event);
    if (data.events.length > 5000) {
      data.events = data.events.slice(-5000);
    }
  });

  return event;
}

export async function recordRsvp(
  input: Omit<RsvpEntry, 'id' | 'createdAt'>
): Promise<RsvpEntry> {
  const entry: RsvpEntry = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    ...input,
  };

  await mutateStore((data) => {
    data.rsvps.push(entry);
  });

  return entry;
}

export async function deleteRsvp(id: string): Promise<boolean> {
  let deleted = false;
  await mutateStore((data) => {
    const before = data.rsvps.length;
    data.rsvps = data.rsvps.filter((item) => item.id !== id);
    deleted = data.rsvps.length < before;
  });
  return deleted;
}

export async function getAnalyticsSummary() {
  const data = await readStore();

  const uniqueVisitorsSet = new Set<string>();
  const eventCounts: Record<TrackEventType, number> = {
    page_view: 0,
    scratch_reveal: 0,
    music_play: 0,
    map_click: 0,
    qr_click: 0,
    rsvp_submit: 0,
  };
  const deviceCounts: Record<'Mobile' | 'Tablet' | 'Desktop', number> = {
    Mobile: 0,
    Tablet: 0,
    Desktop: 0,
  };

  const dailyMap = new Map<string, { date: string; views: number; clicks: number }>();

  for (const ev of data.events) {
    if (ev.visitorId) uniqueVisitorsSet.add(ev.visitorId);
    if (ev.type in eventCounts) {
      eventCounts[ev.type] += 1;
    }
    if (ev.device in deviceCounts) {
      deviceCounts[ev.device] += 1;
    }

    const dayKey = ev.timestamp.slice(0, 10);
    const existing = dailyMap.get(dayKey) || { date: dayKey, views: 0, clicks: 0 };
    if (ev.type === 'page_view') {
      existing.views += 1;
    } else {
      existing.clicks += 1;
    }
    dailyMap.set(dayKey, existing);
  }

  const totalClicks =
    eventCounts.scratch_reveal +
    eventCounts.music_play +
    eventCounts.map_click +
    eventCounts.qr_click +
    eventCounts.rsvp_submit;

  let attendingResponses = 0;
  let attendingGuests = 0;
  let maybeResponses = 0;
  let maybeGuests = 0;
  let declinedResponses = 0;

  for (const rsvp of data.rsvps) {
    if (rsvp.status === 'attending') {
      attendingResponses += 1;
      attendingGuests += Math.max(1, Number(rsvp.guestsCount) || 1);
    } else if (rsvp.status === 'maybe') {
      maybeResponses += 1;
      maybeGuests += Math.max(1, Number(rsvp.guestsCount) || 1);
    } else {
      declinedResponses += 1;
    }
  }

  const dailyActivity = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14);

  return {
    overview: {
      totalPageViews: eventCounts.page_view,
      uniqueVisitors: uniqueVisitorsSet.size,
      totalClicks,
      totalRsvps: data.rsvps.length,
      attendingResponses,
      attendingGuests,
      maybeResponses,
      maybeGuests,
      declinedResponses,
    },
    eventCounts,
    deviceCounts,
    dailyActivity,
    rsvps: [...data.rsvps].reverse(),
    recentEvents: [...data.events].slice(-100).reverse(),
  };
}
