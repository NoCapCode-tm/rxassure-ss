import { uploadBufferToCloudinary } from '../config/cloudinary.js';
import { AppError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * POST /api/uploads/image
 * Streams an uploaded memory-buffer image directly to Cloudinary.
 */
export const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file || !req.file.buffer) {
    throw new AppError(400, 'Please attach an image file (JPG, PNG, or WebP).');
  }

  const category = req.body?.category || 'pharmacists';
  const uploaded = await uploadBufferToCloudinary(req.file.buffer, { category });

  res.status(201).json(uploaded);
});
