import { Request, Response, NextFunction } from 'express';
import twilio from 'twilio';
import { config } from '../config/environment';
import { logger } from '../utils/logger';

export function twilioAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // WARNING: Allow bypassing signature validation for development/testing only
  if (config.DISABLE_SIGNATURE_VALIDATION) {
    logger.warn({
      msg: '⚠️  SECURITY WARNING: Signature validation is DISABLED',
      environment: config.NODE_ENV,
      path: req.originalUrl
    });
    next();
    return;
  }

  const twilioSignature = req.headers['x-twilio-signature'] as string;

  // Construct the URL for signature validation
  // If SERVER_URL is configured, use it (important when behind proxies/ngrok)
  let url: string;
  if (config.SERVER_URL) {
    url = `${config.SERVER_URL}${req.originalUrl}`;
  } else {
    url = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
  }

  // Log request details for debugging
  const constructedUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
  logger.debug({
    msg: 'Validating Twilio signature - FULL REQUEST',
    signature: twilioSignature,
    urlUsedForValidation: url,
    constructedFromRequest: constructedUrl,
    usingServerUrl: !!config.SERVER_URL,
    serverUrl: config.SERVER_URL,
    protocol: req.protocol,
    host: req.get('host'),
    originalUrl: req.originalUrl,
    method: req.method,
    headers: req.headers,
    body: req.body
  });

  // Validate the request is coming from Twilio using auth token
  const isValid = twilio.validateRequest(
    config.TWILIO_AUTH_TOKEN,
    twilioSignature,
    url,
    req.body
  );

  logger.info({
    msg: 'Twilio signature validation result',
    isValid: isValid,
    signature: twilioSignature,
    url: url
  });

  if (isValid) {
    next();
  } else {
    logger.warn({
      msg: 'Invalid Twilio signature - REQUEST REJECTED',
      signature: twilioSignature,
      url: url,
      authTokenLength: config.TWILIO_AUTH_TOKEN?.length,
      authTokenPrefix: config.TWILIO_AUTH_TOKEN?.substring(0, 8) + '...'
    });

    res.status(403).send('Invalid signature');
  }
}