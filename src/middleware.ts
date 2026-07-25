import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifySessionToken, SESSION_COOKIE } from '@/lib/auth/jwt';

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const publicAdminPaths = ['/admin/login', '/admin/setup'];
  const isPublicAdminPath = publicAdminPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`));

  // Never bounce /admin/setup away based on a JWT alone — a stale cookie after
  // admin reset would otherwise block creating new credentials.
  if (pathname === '/admin/setup' || pathname.startsWith('/admin/setup/')) {
    const response = NextResponse.next();
    response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  if (pathname.startsWith('/admin') && !isPublicAdminPath) {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    if (!token) {
      return NextResponse.redirect(new URL('/admin/login', request.url));
    }
    const session = await verifySessionToken(token);
    if (!session) {
      return NextResponse.redirect(new URL('/admin/login', request.url));
    }
  }

  if (pathname === '/admin/login' || pathname.startsWith('/admin/login/')) {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    if (token) {
      const session = await verifySessionToken(token);
      if (session) {
        return NextResponse.redirect(new URL('/admin', request.url));
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*'],
};
