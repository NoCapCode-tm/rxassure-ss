import jwt from 'jsonwebtoken';
import Admin from '../models/Admin.js';
import { AppError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Verifies Authorization: Bearer <token> JWT and attaches req.admin.
 */
export const requireAdmin = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new AppError(401, 'Authentication token is missing.');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError(401, 'Authentication token is missing.');
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    throw new AppError(500, 'JWT_SECRET is not configured on the server.');
  }

  const decoded = jwt.verify(token, jwtSecret);
  const adminId = decoded?.id || decoded?.sub;
  if (!adminId) {
    throw new AppError(401, 'Invalid authentication token payload.');
  }

  const admin = await Admin.findById(adminId).select('-passwordHash').lean();
  if (!admin) {
    throw new AppError(401, 'Admin account no longer exists.');
  }

  if (admin.role !== 'superadmin') {
    throw new AppError(403, 'Insufficient permissions for admin access.');
  }

  req.admin = {
    id: String(admin._id),
    email: admin.email,
    name: admin.name || 'RxAssure Superadmin',
    role: admin.role,
  };

  next();
});
