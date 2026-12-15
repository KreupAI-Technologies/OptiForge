import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerModuleOptions } from '@nestjs/throttler';

/**
 * Rate Limiting Configuration
 * Protects against brute force and DDoS attacks
 */
export const rateLimitConfig: ThrottlerModuleOptions = {
  throttlers: [
    {
      name: 'short',
      ttl: 1000, // 1 second
      limit: 10, // 10 requests per second
    },
    {
      name: 'medium',
      ttl: 10000, // 10 seconds
      limit: 50, // 50 requests per 10 seconds
    },
    {
      name: 'long',
      ttl: 60000, // 1 minute
      limit: 100, // 100 requests per minute
    },
  ],
};

/**
 * Custom Throttler Guard
 * Extends default guard with custom logic
 */
@Injectable()
export class CustomThrottlerGuard extends ThrottlerGuard {
  /**
   * Client IP for rate limiting.
   *
   * Uses `req.ip`, which Express derives from X-Forwarded-For only through
   * proxies listed in TRUST_PROXY (see trust-proxy.ts). Reading the header
   * directly let any client send a fresh value per request and dodge every
   * limit, including the login limit.
   */
  protected async getTracker(req: Record<string, any>): Promise<string> {
    return req.ip || req.socket?.remoteAddress || 'unknown';
  }

  /**
   * Skip rate limiting for certain routes
   */
  protected async shouldSkip(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const path = request.path;

    // Skip rate limiting for health checks
    const skipPaths = ['/health', '/api/health', '/api/v1/health'];
    return skipPaths.some((p) => path.startsWith(p));
  }
}

/**
 * Rate limit configuration for specific endpoints
 */
export const endpointRateLimits = {
  // Auth endpoints - stricter limits
  auth: {
    login: { ttl: 60000, limit: 5 }, // 5 login attempts per minute
    register: { ttl: 3600000, limit: 10 }, // 10 registrations per hour
    forgotPassword: { ttl: 3600000, limit: 3 }, // 3 password resets per hour
  },
  // API endpoints - standard limits
  api: {
    read: { ttl: 1000, limit: 30 }, // 30 reads per second
    write: { ttl: 1000, limit: 10 }, // 10 writes per second
    bulk: { ttl: 60000, limit: 5 }, // 5 bulk operations per minute
  },
  // File uploads - very strict
  upload: {
    single: { ttl: 60000, limit: 10 }, // 10 uploads per minute
    bulk: { ttl: 3600000, limit: 20 }, // 20 bulk uploads per hour
  },
};
