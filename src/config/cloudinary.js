import { v2 as cloudinary } from 'cloudinary';
import { AppError } from '../utils/errors.js';

const FOLDER_BY_CATEGORY = {
  pharmacists: 'rxassure/pharmacists',
  owners: 'rxassure/pharmacists',
  stores: 'rxassure/stores',
  storefront: 'rxassure/intake/storefronts',
  interior: 'rxassure/intake/interiors',
  logo: 'rxassure/intake/logos',
  intake_owner: 'rxassure/intake/owners',
  intake: 'rxassure/intake',
};

function ensureCloudinaryConfigured() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (
    !cloudName ||
    !apiKey ||
    !apiSecret ||
    cloudName === 'your_cloud_name' ||
    apiKey === 'your_api_key' ||
    apiSecret === 'your_api_secret'
  ) {
    throw new AppError(
      503,
      'Cloudinary media storage is not configured. Check CLOUDINARY_* environment variables.',
    );
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

/**
 * Streams an in-memory image buffer directly to Cloudinary without touching local disk.
 */
export async function uploadBufferToCloudinary(
  buffer,
  { category = 'pharmacists' } = {},
) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError(400, 'Uploaded image buffer is empty.');
  }

  ensureCloudinaryConfigured();

  const normalizedCategory = String(category || 'pharmacists')
    .trim()
    .toLowerCase();
  const folder = FOLDER_BY_CATEGORY[normalizedCategory] || 'rxassure/pharmacists';
  const maxDim = normalizedCategory === 'stores' ? 1200 : 500;

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        transformation: [
          {
            width: maxDim,
            height: maxDim,
            crop: 'limit',
            quality: 'auto',
          },
        ],
      },
      (error, result) => {
        if (error) {
          return reject(
            new AppError(502, `Media upload failed: ${error.message}`),
          );
        }
        return resolve({
          url: result.secure_url,
          secureUrl: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
        });
      },
    );

    uploadStream.end(buffer);
  });
}
