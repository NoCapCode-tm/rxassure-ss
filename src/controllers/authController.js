import jwt from 'jsonwebtoken';
import Admin from '../models/Admin.js';
import { AppError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function formatAdminProfile(admin) {
  const email = admin.email || '';
  const name = admin.name || 'RxAssure Superadmin';
  const rawBase = name !== 'RxAssure Superadmin' ? name : email.split('@')[0];
  const initials =
    rawBase
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 2)
      .toUpperCase() || 'RX';

  return {
    id: String(admin._id),
    email,
    name,
    role: admin.role,
    initials,
  };
}

/**
 * POST /api/auth/login
 * Authenticates superadmin credentials and issues a signed JWT.
 */
export const login = asyncHandler(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    throw new AppError(400, 'Both email and password are required.');
  }

  const admin = await Admin.findOne({ email });
  if (!admin) {
    throw new AppError(401, 'Invalid email or password.');
  }

  const isValid = await admin.comparePassword(password);
  if (!isValid) {
    throw new AppError(401, 'Invalid email or password.');
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    throw new AppError(500, 'JWT_SECRET is not configured on the server.');
  }

  const token = jwt.sign(
    {
      id: String(admin._id),
      email: admin.email,
      role: admin.role,
    },
    jwtSecret,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    },
  );

  const profile = formatAdminProfile(admin);

  res.status(200).json({
    token,
    admin: profile,
    user: profile,
  });
});

/**
 * GET /api/auth/me
 * Returns the currently authenticated superadmin profile.
 */
export const getMe = asyncHandler(async (req, res) => {
  const profile = {
    ...req.admin,
    initials:
      req.admin.name
        ?.replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 2)
        .toUpperCase() || 'RX',
  };

  res.status(200).json({
    admin: profile,
    user: profile,
  });
});
