import { NextRequest, NextResponse } from 'next/server';
import { recordEvent, recordRsvp, RsvpStatus } from '@/lib/store';

const VALID_STATUSES = new Set<RsvpStatus>(['attending', 'maybe', 'declined']);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const contact = typeof body?.contact === 'string' ? body.contact.trim() : '';
    const status = body?.status as RsvpStatus;
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    const visitorId =
      typeof body?.visitorId === 'string' ? body.visitorId.trim().slice(0, 64) : 'anonymous';

    if (!name || name.length < 2) {
      return NextResponse.json({ error: 'Please enter your name.' }, { status: 400 });
    }

    if (!VALID_STATUSES.has(status)) {
      return NextResponse.json({ error: 'Invalid attendance status.' }, { status: 400 });
    }

    const rawGuests = Number(body?.guestsCount);
    const guestsCount =
      status === 'declined'
        ? 0
        : Number.isFinite(rawGuests)
          ? Math.min(20, Math.max(1, Math.round(rawGuests)))
          : 1;

    const entry = await recordRsvp({
      name: name.slice(0, 100),
      contact: contact.slice(0, 100),
      status,
      guestsCount,
      message: message.slice(0, 500),
      visitorId,
    });

    const ua = req.headers.get('user-agent') || '';
    const lower = ua.toLowerCase();
    const device = /ipad|tablet/.test(lower)
      ? 'Tablet'
      : /mobi|android|iphone/.test(lower)
        ? 'Mobile'
        : 'Desktop';

    await recordEvent({
      type: 'rsvp_submit',
      visitorId,
      device,
      referrer: '',
      path: '/',
    });

    return NextResponse.json({ ok: true, rsvp: entry }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to submit RSVP' }, { status: 500 });
  }
}
