import { NextRequest, NextResponse } from 'next/server';
import { deleteRsvp, getAnalyticsSummary } from '@/lib/store';

function isAuthorized(req: NextRequest): boolean {
  const expected = process.env.ADMIN_PASSCODE || 'nikkah2027';
  const provided =
    req.headers.get('x-admin-passcode') ||
    req.nextUrl.searchParams.get('passcode') ||
    '';
  return provided === expected;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const summary = await getAnalyticsSummary();
  return NextResponse.json(summary);
}

export async function DELETE(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Missing id' }, { status: 400 });
  }

  const deleted = await deleteRsvp(id);
  if (!deleted) {
    return NextResponse.json({ error: 'RSVP not found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
