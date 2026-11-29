import { NextRequest, NextResponse } from 'next/server';
import { recordEvent, TrackEventType } from '@/lib/store';

const VALID_EVENTS = new Set<TrackEventType>([
  'page_view',
  'scratch_reveal',
  'music_play',
  'map_click',
  'qr_click',
  'rsvp_submit',
]);

function detectDevice(ua: string): 'Mobile' | 'Tablet' | 'Desktop' {
  const lower = ua.toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(lower)) return 'Tablet';
  if (/mobi|android|iphone|ipod/.test(lower)) return 'Mobile';
  return 'Desktop';
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const type = body?.type as TrackEventType;

    if (!VALID_EVENTS.has(type)) {
      return NextResponse.json({ error: 'Invalid event type' }, { status: 400 });
    }

    const ua = req.headers.get('user-agent') || '';
    const visitorId =
      typeof body?.visitorId === 'string' && body.visitorId.trim()
        ? body.visitorId.trim().slice(0, 64)
        : 'anonymous';

    const event = await recordEvent({
      type,
      visitorId,
      device: detectDevice(ua),
      referrer:
        typeof body?.referrer === 'string' ? body.referrer.slice(0, 200) : '',
      path: typeof body?.path === 'string' ? body.path.slice(0, 120) : '/',
    });

    return NextResponse.json({ ok: true, id: event.id }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to record event' }, { status: 500 });
  }
}
