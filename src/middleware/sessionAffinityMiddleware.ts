import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

/**
 * Session Affinity Middleware
 *
 * Sets a sticky session cookie that nginx can use for load balancing.
 * This ensures that requests from the same client are routed to the same
 * backend server when possible.
 *
 * nginx configuration example:
 *
 * upstream backend {
 *   server backend1.example.com;
 *   server backend2.example.com;
 *   sticky cookie srv_id expires=1h domain=.example.com path=/;
 * }
 *
 * Or for open-source nginx without sticky module:
 *
 * upstream backend {
 *   ip_hash;
 *   server backend1.example.com;
 *   server backend2.example.com;
 * }
 */

const COOKIE_NAME = 'DFCX_SESSION';
const COOKIE_MAX_AGE = 3600000; // 1 hour in milliseconds

/**
 * Generate a simple session identifier
 */
function generateSessionId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;
}

/**
 * Middleware to set session affinity cookie
 */
export function sessionAffinityMiddleware(req: Request, res: Response, next: NextFunction): void {
  try {
    // Check if session cookie already exists
    const existingSessionId = req.cookies?.[COOKIE_NAME];

    if (existingSessionId) {
      // Cookie exists, refresh it
      res.cookie(COOKIE_NAME, existingSessionId, {
        maxAge: COOKIE_MAX_AGE,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production', // HTTPS only in production
        sameSite: 'lax',
        path: '/'
      });

      logger.debug({
        msg: 'Session affinity cookie refreshed',
        sessionId: existingSessionId,
        path: req.path
      });
    } else {
      // Generate new session ID
      const newSessionId = generateSessionId();

      res.cookie(COOKIE_NAME, newSessionId, {
        maxAge: COOKIE_MAX_AGE,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/'
      });

      logger.debug({
        msg: 'New session affinity cookie created',
        sessionId: newSessionId,
        path: req.path
      });
    }
  } catch (error) {
    // Non-fatal error - log but continue
    logger.warn({
      msg: 'Error setting session affinity cookie',
      error: error instanceof Error ? error.message : String(error)
    });
  }

  next();
}
