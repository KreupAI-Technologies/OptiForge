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

// Some networks (company proxies) percent-encode the parentheses of route
// groups such as (modules) on the way here. Next finds a static file by its
// exact or its fully decoded path, so /%28modules%29/.../%5Bid%5D/page.js is a
// 404 and every detail page stays empty. Map it back to the real path.
const ENCODED_ROUTE_GROUP = /^(\/_next\/static\/chunks\/app\/)%28([a-z-]+)%29\//i;

export function middleware(request: NextRequest) {
    const { pathname } = request.nextUrl;

    if (pathname.startsWith('/_next/static/')) {
        const url = new URL(request.url);
        url.pathname = url.pathname.replace(ENCODED_ROUTE_GROUP, '$1($2)/');
        return NextResponse.rewrite(url);
    }

    if (DEMO_MODE) {
        if (pathname === '/' || pathname === '/login') {
            return NextResponse.redirect(new URL('/dashboard', request.url));
        }
        return NextResponse.next();
    }

    // 1. Define public routes that don't require authentication
    //    (/public and /external: pages a client opens from a link, without an account)
    const publicRoutes = [
        '/login',
        '/register',
        '/forgot-password',
        '/reset-password',
        '/offline',
        '/public/',
        '/external/',
    ];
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
        // Page code whose route group arrived percent-encoded (see above).
        '/_next/static/chunks/app/(%28.*)',
    ],
};
