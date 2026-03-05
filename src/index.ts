import { app } from './server';
import { config } from './config/environment';
import { logger } from './utils/logger';

// Start server
const PORT = config.PORT;
app.listen(PORT, () => {
  logger.info({ msg: `Server running on port ${PORT} in ${config.NODE_ENV} mode` });
  logger.info({ msg: `Health check available at http://localhost:${PORT}/health` });

  // Security warning if signature validation is disabled
  if (config.DISABLE_SIGNATURE_VALIDATION) {
    logger.warn({
      msg: '⚠️  ⚠️  ⚠️  SECURITY WARNING: Twilio signature validation is DISABLED ⚠️  ⚠️  ⚠️'
    });
    logger.warn({
      msg: 'This should ONLY be used for development/testing. NEVER in production!'
    });
  }
});

// Handle graceful shutdown
process.on('SIGTERM', () => {
  logger.info({ msg: 'SIGTERM received, shutting down gracefully' });
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info({ msg: 'SIGINT received, shutting down gracefully' });
  process.exit(0);
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error({
    msg: 'Uncaught exception',
    error
  });
  // Exit with error
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error({
    msg: 'Unhandled promise rejection',
    reason,
    promise
  });
  // Exit with error
  process.exit(1);
});