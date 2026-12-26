import { Router } from 'express';
import { getMe, login } from '../controllers/authController.js';
import { requireAdmin } from '../middleware/auth.js';

export function createAuthRouter({ authLimiter } = {}) {
  const router = Router();

  if (authLimiter) {
    router.post('/login', authLimiter, login);
  } else {
    router.post('/login', login);
  }

  router.get('/me', requireAdmin, getMe);

  return router;
}

export default createAuthRouter();
