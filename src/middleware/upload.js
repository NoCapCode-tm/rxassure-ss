import multer from 'multer';
import { AppError } from '../utils/errors.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_INTAKE_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const storage = multer.memoryStorage();

function imageFileFilter(_req, file, cb) {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return cb(
      new AppError(
        400,
        'Unsupported image type. Only JPG, PNG, and WebP files are allowed.',
      ),
    );
  }
  return cb(null, true);
}

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 4,
  },
  fileFilter: imageFileFilter,
});

const intakeUpload = multer({
  storage,
  limits: {
    fileSize: MAX_INTAKE_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: imageFileFilter,
});

const singleUploadFields = upload.fields([
  { name: 'photo', maxCount: 1 },
  { name: 'file', maxCount: 1 },
  { name: 'image', maxCount: 1 },
  { name: 'pharmacistPhoto', maxCount: 1 },
]);

const storeUploadFields = upload.fields([
  { name: 'pharmacistPhoto', maxCount: 1 },
  { name: 'storeImage', maxCount: 1 },
  { name: 'ownerImage', maxCount: 1 },
  { name: 'photo', maxCount: 1 },
]);

/**
 * Handles single image upload (memory buffer) and normalizes req.file.
 */
export function uploadSingleImage(req, res, next) {
  singleUploadFields(req, res, (err) => {
    if (err) return next(err);
    const files = req.files || {};
    req.file =
      files.photo?.[0] ||
      files.pharmacistPhoto?.[0] ||
      files.image?.[0] ||
      files.file?.[0] ||
      null;
    return next();
  });
}

/**
 * Handles public 5-step intake image upload (up to 10 MB).
 */
export function uploadIntakeImage(req, res, next) {
  const fields = intakeUpload.fields([
    { name: 'photo', maxCount: 1 },
    { name: 'file', maxCount: 1 },
    { name: 'image', maxCount: 1 },
  ]);
  fields(req, res, (err) => {
    if (err) return next(err);
    const files = req.files || {};
    req.file =
      files.photo?.[0] || files.image?.[0] || files.file?.[0] || null;
    return next();
  });
}

/**
 * Parses multipart store media fields only for multipart/form-data requests;
 * passes JSON requests directly through.
 */
export function uploadStoreMedia(req, res, next) {
  if (!req.is('multipart/form-data')) {
    return next();
  }
  return storeUploadFields(req, res, next);
}
