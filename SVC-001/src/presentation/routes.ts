import { Router } from 'express';
import { AuthController } from './auth.controller';

/**
 * Mounts only the approved HTTP API surface for SVC-001:
 * - GET  /health
 * - POST /api/auth/login
 * - POST /api/auth/mfa/verify
 * - GET  /api/users/me/mfa-settings
 * - PUT  /api/users/me/mfa-settings
 * - POST /api/auth/refresh
 * - POST /api/auth/logout
 */
export function createRoutes(controller: AuthController): Router {
  const router = Router();

  router.get('/health', controller.health);
  router.post('/api/auth/login', controller.login);
  router.post('/api/auth/mfa/verify', controller.verifyMfa);
  router.get('/api/users/me/mfa-settings', controller.getMfaSettings);
  router.put('/api/users/me/mfa-settings', controller.updateMfaSettings);
  router.post('/api/auth/refresh', controller.refresh);
  router.post('/api/auth/logout', controller.logout);

  return router;
}
