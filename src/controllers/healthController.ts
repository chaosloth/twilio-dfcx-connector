import { Request, Response } from 'express';
import { config } from '../config/environment';

export class HealthController {
  check(req: Request, res: Response): void {
    res.status(200).json({
      status: 'ok',
      version: process.env.npm_package_version || '1.0.0',
      environment: config.NODE_ENV,
      serverUrl: config.SERVER_URL || 'not configured',
      timestamp: new Date().toISOString()
    });
  }
}