import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Next.js Middleware for Route Protection
 * Validates the presence of an access token in cookies
 */
// DEMO MODE: baked into the deployed image. Auth is bypassed (frontend and
// backend are on different domains, so the HttpOnly access_token cookie can't
// be shared) and the entry points land straight on the dashboard. Off by
// default so local dev keeps the real token gate. See context/AuthContext.tsx.
const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

export function middleware(request: NextRequest) {
    const { pathname } = request.nextUrl;

    if (DEMO_MODE) {
        if (pathname === '/' || pathname === '/login') {
            return NextResponse.redirect(new URL('/dashboard', request.url));
        }
        return NextResponse.next();
    }

    // 1. Define public routes that don't require authentication
    const publicRoutes = ['/login', '/register', '/forgot-password', '/reset-password', '/offline'];
    const isPublicRoute = publicRoutes.some((route) => pathname.startsWith(route));

    // 2. Define static assets or API routes to skip
    const isStaticFile = pathname.match(/\.(.*)$/);
    const isApiRoute = pathname.startsWith('/api/');

    if (isPublicRoute || isStaticFile || isApiRoute) {
        return NextResponse.next();
    }

    // 3. Check for a session cookie. These are only visible here when the
    //    API is served from this origin (API_PROXY_TARGET) or the backend
    //    sets AUTH_COOKIE_DOMAIN to a parent domain. The access token lasts
    //    an hour; the refresh token keeps the session, and the API client
    //    renews the access token on the first 401.
    const hasSession =
        !!request.cookies.get('access_token')?.value || !!request.cookies.get('refresh_token')?.value;

    // 4. Redirect to login if there is no session on a protected route
    if (!hasSession) {
        const loginUrl = new URL('/login', request.url);
        // Store the original destination to redirect back after login
        loginUrl.searchParams.set('callbackUrl', pathname);
        return NextResponse.redirect(loginUrl);
    }

    return NextResponse.next();
}

// See "Matching Paths" below to learn more
export const config = {
    matcher: [
        /*
         * Match all request paths except for the ones starting with:
         * - api (API routes)
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico (favicon file)
         */
        '/((?!api|_next/static|_next/image|favicon.ico).*)',
    ],
};
