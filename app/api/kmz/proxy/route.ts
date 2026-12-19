import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_BYTES = 25 * 1024 * 1024; // 25 MB safety limit

function isDisallowedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().trim();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h === '0.0.0.0' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  // Block RFC1918 / link-local IPv4 ranges
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

export async function GET(request: NextRequest) {
  const rawUrl = request.nextUrl.searchParams.get('url')?.trim();
  if (!rawUrl) {
    return NextResponse.json({ error: 'Missing url parameter.' }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: 'Invalid URL format.' }, { status: 400 });
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return NextResponse.json({ error: 'Only http(s) URLs are supported.' }, { status: 400 });
  }

  if (isDisallowedHost(parsed.hostname)) {
    return NextResponse.json(
      { error: 'Private or loopback addresses cannot be fetched via proxy.' },
      { status: 403 }
    );
  }

  try {
    const upstream = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: {
        Accept: 'application/vnd.google-earth.kmz, application/vnd.google-earth.kml+xml, application/octet-stream, */*',
      },
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Remote server returned HTTP ${upstream.status}.` },
        { status: 502 }
      );
    }

    const contentLength = Number(upstream.headers.get('content-length') || '0');
    if (contentLength > MAX_BYTES) {
      return NextResponse.json(
        { error: 'KMZ/KML file exceeds the 25 MB limit.' },
        { status: 413 }
      );
    }

    const arrayBuffer = await upstream.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_BYTES) {
      return NextResponse.json(
        { error: 'KMZ/KML file exceeds the 25 MB limit.' },
        { status: 413 }
      );
    }

    const contentType =
      upstream.headers.get('content-type') || 'application/octet-stream';
    const etag = upstream.headers.get('etag');

    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'Cache-Control': 'private, max-age=300',
    };
    if (etag) {
      headers['X-Source-ETag'] = etag;
    }

    return new NextResponse(arrayBuffer, { status: 200, headers });
  } catch {
    return NextResponse.json(
      { error: 'Unable to fetch the hosted KMZ/KML URL.' },
      { status: 502 }
    );
  }
}
