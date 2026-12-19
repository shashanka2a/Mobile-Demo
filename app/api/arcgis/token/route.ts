import { NextRequest, NextResponse } from 'next/server';
import { getArcGisAccessToken } from '@/lib/arcgis/tokenService';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const forceRefresh = request.nextUrl.searchParams.get('refresh') === '1';
  const result = await getArcGisAccessToken({ forceRefresh });

  const headers = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    Pragma: 'no-cache',
  };

  if (!result.ok) {
    return NextResponse.json(
      {
        configured: result.configured,
        authenticated: false,
        errorCode: result.errorCode,
        message: result.message,
      },
      { status: result.httpStatus, headers }
    );
  }

  return NextResponse.json(
    {
      configured: true,
      authenticated: true,
      token: result.token,
      expiresAt: result.expiresAt,
      expiresIn: result.expiresIn,
      cached: result.cached,
    },
    { status: 200, headers }
  );
}
