import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

// Custom error class for application errors
export class AppError extends Error {
  statusCode: number;
  isOperational: boolean;

  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export function errorHandlerMiddleware(
  err: Error | AppError,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Default to 500 internal server error
  const statusCode = (err as AppError).statusCode || 500;
  const isOperational = (err as AppError).isOperational || false;

  // Log error
  logger.error({
    msg: 'Error handling request',
    error: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
    isOperational
  });

  // Respond with error
  res.status(statusCode).json({
    success: false,
    error: process.env.NODE_ENV === 'production' && !isOperational
      ? 'Something went wrong, please try again later.'
      : err.message
  });
}