import mongoose from 'mongoose';
import Store from '../models/Store.js';
import MedicineStock from '../models/MedicineStock.js';
import { uploadBufferToCloudinary } from '../config/cloudinary.js';
import { AppError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  buildLiveUrl,
  escapeRegex,
  isValidHttpUrl,
  parseBoolean,
  parseOptionalNumber,
  serializeAdminStore,
  serializePublicStockItem,
  serializePublicStore,
  slugify,
  titleCase,
} from '../utils/storeHelpers.js';

function getIstDayStart(referenceDate = new Date()) {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(referenceDate.getTime() + istOffsetMs);
  const utcMidnightOfIstDay = Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate(),
    0,
    0,
    0,
    0,
  );
  return new Date(utcMidnightOfIstDay - istOffsetMs);
}

function buildSearchFilter(query) {
  const filter = {};
  const search = String(query.search || '').trim();
  const storeType = String(query.storeType || '').trim().toLowerCase();

  if (storeType === 'retail' || storeType === 'hospital') {
    filter.storeType = storeType;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { storeName: regex },
      { city: regex },
      { locality: regex },
      { drugLicenseNumber: regex },
      { storeSlug: regex },
    ];
  }

  return filter;
}

function assertNoInlineBase64(body) {
  const urlFields = ['pharmacistPhotoUrl', 'storeImageUrl', 'ownerImageUrl'];
  for (const field of urlFields) {
    const value = body?.[field];
    if (typeof value === 'string' && value.trim()) {
      if (!isValidHttpUrl(value)) {
        throw new AppError(
          400,
          `${field} must be a valid HTTP(S) URL. Base64 data URIs are not allowed.`,
        );
      }
    }
  }
}

async function resolveUploadedStoreMedia(req) {
  const files = req.files || {};
  const pharmacistFile = files.pharmacistPhoto?.[0] || files.photo?.[0] || null;
  const storeFile = files.storeImage?.[0] || null;
  const ownerFile = files.ownerImage?.[0] || null;

  const [pharmacistUpload, storeUpload, ownerUpload] = await Promise.all([
    pharmacistFile
      ? uploadBufferToCloudinary(pharmacistFile.buffer, {
          category: 'pharmacists',
        })
      : null,
    storeFile
      ? uploadBufferToCloudinary(storeFile.buffer, { category: 'stores' })
      : null,
    ownerFile
      ? uploadBufferToCloudinary(ownerFile.buffer, { category: 'owners' })
      : null,
  ]);

  return {
    pharmacistPhotoUrl: pharmacistUpload?.secureUrl || null,
    storeImageUrl: storeUpload?.secureUrl || null,
    ownerImageUrl: ownerUpload?.secureUrl || null,
  };
}

/**
 * GET /api/admin/dashboard
 * Returns KPI counts and paginated/searchable recent pharmacy submissions.
 */
export const getDashboard = asyncHandler(async (req, res) => {
  const now = new Date();
  const todayStart = getIstDayStart(now);
  const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(req.query.limit, 10) || 20),
  );
  const skip = (page - 1) * limit;

  const filter = buildSearchFilter(req.query);

  const [facetStats, filteredTotal, stores] = await Promise.all([
    Store.aggregate([
      {
        $facet: {
          total: [{ $count: 'count' }],
          retail: [{ $match: { storeType: 'retail' } }, { $count: 'count' }],
          hospital: [{ $match: { storeType: 'hospital' } }, { $count: 'count' }],
          today: [
            { $match: { createdAt: { $gte: todayStart } } },
            { $count: 'count' },
          ],
          week: [
            { $match: { createdAt: { $gte: weekStart } } },
            { $count: 'count' },
          ],
        },
      },
    ]),
    Store.countDocuments(filter),
    Store.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  const counts = facetStats[0] || {};
  const stats = {
    totalSubmissions: counts.total?.[0]?.count || 0,
    retailCount: counts.retail?.[0]?.count || 0,
    hospitalCount: counts.hospital?.[0]?.count || 0,
    submittedToday: counts.today?.[0]?.count || 0,
    submittedThisWeek: counts.week?.[0]?.count || 0,
  };

  res.status(200).json({
    stats,
    recentSubmissions: stores.map(serializeAdminStore),
    pagination: {
      total: filteredTotal,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(filteredTotal / limit)),
    },
  });
});

/**
 * GET /api/admin/stores & GET /api/stores
 * Returns pharmacy submissions sorted newest-first for the control panel.
 */
export const listStores = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(
    200,
    Math.max(1, Number.parseInt(req.query.limit, 10) || 100),
  );
  const skip = (page - 1) * limit;
  const filter = buildSearchFilter(req.query);

  const [total, stores] = await Promise.all([
    Store.countDocuments(filter),
    Store.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  res.status(200).json({
    stores: stores.map(serializeAdminStore),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

/**
 * POST /api/admin/stores & POST /api/stores
 * Creates a UPFSDA-compliant pharmacy record (multipart or JSON) and enforces unique slugs.
 */
export const createStore = asyncHandler(async (req, res) => {
  const body = req.body || {};
  assertNoInlineBase64(body);

  const uploadedMedia = await resolveUploadedStoreMedia(req);

  const stateCode = slugify(body.stateCode || 'up') || 'up';
  const rawCity = String(body.city || '').trim();
  const city = slugify(rawCity);
  if (!city) {
    throw new AppError(400, 'A valid city name is required.');
  }

  const slugSource =
    body.storeSlug ||
    [body.storeName, body.locality].filter((v) => v && String(v).trim()).join(' ');
  const storeSlug = slugify(slugSource);
  if (!storeSlug) {
    throw new AppError(400, 'A valid storeSlug is required.');
  }

  const existing = await Store.findOne({ stateCode, city, storeSlug }).lean();
  if (existing) {
    throw new AppError(
      409,
      `A store with slug "${storeSlug}" already exists in city "${city}".`,
    );
  }

  const pharmacistPhotoUrl =
    uploadedMedia.pharmacistPhotoUrl ||
    String(body.pharmacistPhotoUrl || '').trim() ||
    uploadedMedia.ownerImageUrl ||
    String(body.ownerImageUrl || '').trim();

  if (!pharmacistPhotoUrl) {
    throw new AppError(
      400,
      'pharmacistPhoto (file upload) or pharmacistPhotoUrl (HTTPS URL) is required.',
    );
  }

  const storeImageUrl =
    uploadedMedia.storeImageUrl || String(body.storeImageUrl || '').trim();
  const ownerImageUrl =
    uploadedMedia.ownerImageUrl ||
    String(body.ownerImageUrl || '').trim() ||
    pharmacistPhotoUrl;

  const lat = parseOptionalNumber(body.coordinates?.lat ?? body.lat);
  const lng = parseOptionalNumber(body.coordinates?.lng ?? body.lng);

  const store = await Store.create({
    storeType: body.storeType,
    storeName: body.storeName,
    stateCode,
    city,
    cityDisplay: String(body.cityDisplay || titleCase(rawCity)).trim(),
    locality: body.locality,
    storeSlug,
    slugLocked: parseBoolean(body.slugLocked, true),
    address: body.address,
    postalCode: body.postalCode || '',
    ...(lat !== null && lng !== null ? { coordinates: { lat, lng } } : {}),
    registeredMobile: String(body.registeredMobile || '').trim(),
    timings: body.timings || '',
    establishedYear: body.establishedYear || '',
    gstNumber: body.gstNumber || '',
    drugLicenseNumber: body.drugLicenseNumber,
    drugLicenseForm20: body.drugLicenseForm20 || '',
    drugLicenseForm21: body.drugLicenseForm21 || '',
    licenseHolderName: body.licenseHolderName,
    licenseIssuedBy: body.licenseIssuedBy || undefined,
    licenseValidTill: body.licenseValidTill,
    pharmacistName: body.pharmacistName,
    pharmacistQualification: body.pharmacistQualification || undefined,
    pharmacistRegNumber: body.pharmacistRegNumber,
    pharmacistPhotoUrl,
    storeImageUrl,
    ownerImageUrl,
    templateId: body.templateId || 'classic-medical',
    colorTheme: body.colorTheme || 'clinical-emerald',
    isActive: parseBoolean(body.isActive, true),
  });

  const serialized = serializeAdminStore(store);

  res.status(201).json({
    store: serialized,
    liveUrl: buildLiveUrl(store.city, store.storeSlug),
  });
});

/**
 * GET /api/admin/stores/:id
 * Fetches a single pharmacy record and its stock item count for admin editing.
 */
export const getAdminStoreById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'Invalid store ID.');
  }

  const [store, stockCount] = await Promise.all([
    Store.findById(id).lean(),
    MedicineStock.countDocuments({ storeId: id }),
  ]);

  if (!store) {
    throw new AppError(404, 'Store not found.');
  }

  res.status(200).json({
    store: {
      ...serializeAdminStore(store),
      stockCount,
    },
  });
});

/**
 * PATCH /api/admin/stores/:id
 * Updates store metadata, template, theme, or activation status while protecting locked slugs.
 */
export const updateAdminStore = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'Invalid store ID.');
  }

  const store = await Store.findById(id);
  if (!store) {
    throw new AppError(404, 'Store not found.');
  }

  const body = req.body || {};
  assertNoInlineBase64(body);

  const uploadedMedia = await resolveUploadedStoreMedia(req);

  const nextStateCode =
    body.stateCode !== undefined
      ? slugify(body.stateCode) || store.stateCode
      : store.stateCode;

  let nextCity = store.city;
  if (body.city !== undefined) {
    const sanitizedCity = slugify(body.city);
    if (!sanitizedCity) {
      throw new AppError(400, 'city cannot be empty.');
    }
    nextCity = sanitizedCity;
    if (!body.cityDisplay) {
      store.cityDisplay = titleCase(String(body.city).trim());
    }
  }

  let nextSlug = store.storeSlug;
  if (body.storeSlug !== undefined) {
    const sanitizedSlug = slugify(body.storeSlug);
    if (!sanitizedSlug) {
      throw new AppError(400, 'storeSlug cannot be empty.');
    }
    if (sanitizedSlug !== store.storeSlug) {
      const forceUnlock = parseBoolean(body.forceUnlockSlug, false);
      if (store.slugLocked && !forceUnlock) {
        throw new AppError(
          409,
          'storeSlug is locked to preserve printed QR standees. Pass forceUnlockSlug: true to change it.',
        );
      }
      nextSlug = sanitizedSlug;
    }
  }

  if (
    nextStateCode !== store.stateCode ||
    nextCity !== store.city ||
    nextSlug !== store.storeSlug
  ) {
    const duplicate = await Store.findOne({
      _id: { $ne: store._id },
      stateCode: nextStateCode,
      city: nextCity,
      storeSlug: nextSlug,
    }).lean();

    if (duplicate) {
      throw new AppError(
        409,
        `A store with slug "${nextSlug}" already exists in city "${nextCity}".`,
      );
    }
  }

  store.stateCode = nextStateCode;
  store.city = nextCity;
  store.storeSlug = nextSlug;

  const updatableStringFields = [
    'storeType',
    'storeName',
    'cityDisplay',
    'locality',
    'address',
    'postalCode',
    'registeredMobile',
    'timings',
    'establishedYear',
    'gstNumber',
    'drugLicenseNumber',
    'drugLicenseForm20',
    'drugLicenseForm21',
    'licenseHolderName',
    'licenseIssuedBy',
    'pharmacistName',
    'pharmacistQualification',
    'pharmacistRegNumber',
    'templateId',
    'colorTheme',
  ];

  for (const field of updatableStringFields) {
    if (body[field] !== undefined) {
      store[field] = body[field];
    }
  }

  if (body.licenseValidTill !== undefined) {
    store.licenseValidTill = body.licenseValidTill;
  }
  if (body.slugLocked !== undefined) {
    store.slugLocked = parseBoolean(body.slugLocked, store.slugLocked);
  }
  if (body.isActive !== undefined) {
    store.isActive = parseBoolean(body.isActive, store.isActive);
  }

  if (uploadedMedia.pharmacistPhotoUrl) {
    store.pharmacistPhotoUrl = uploadedMedia.pharmacistPhotoUrl;
  } else if (body.pharmacistPhotoUrl !== undefined) {
    store.pharmacistPhotoUrl = body.pharmacistPhotoUrl;
  }

  if (uploadedMedia.storeImageUrl) {
    store.storeImageUrl = uploadedMedia.storeImageUrl;
  } else if (body.storeImageUrl !== undefined) {
    store.storeImageUrl = body.storeImageUrl;
  }

  if (uploadedMedia.ownerImageUrl) {
    store.ownerImageUrl = uploadedMedia.ownerImageUrl;
  } else if (body.ownerImageUrl !== undefined) {
    store.ownerImageUrl = body.ownerImageUrl;
  }

  const lat = parseOptionalNumber(body.coordinates?.lat ?? body.lat);
  const lng = parseOptionalNumber(body.coordinates?.lng ?? body.lng);
  if (lat !== null && lng !== null) {
    store.coordinates = { lat, lng };
  }

  await store.save();

  res.status(200).json({
    store: serializeAdminStore(store),
    liveUrl: buildLiveUrl(store.city, store.storeSlug),
  });
});

async function loadPublicStoreData(cityParam, slugParam) {
  const city = slugify(cityParam);
  const storeSlug = slugify(slugParam);

  if (!city || !storeSlug) {
    throw new AppError(404, 'Pharmacy storefront not found.');
  }

  const store = await Store.findOne({
    stateCode: 'up',
    city,
    storeSlug,
    isActive: true,
  }).lean();

  if (!store) {
    throw new AppError(404, 'Pharmacy storefront not found.');
  }

  const stockQuery = MedicineStock.find({ storeId: store._id }).sort({
    brandName: 1,
  });

  // Strict Retail Margin Privacy: strip ptr & ptc at the DB query level for retail stores
  if (store.storeType === 'retail') {
    stockQuery.select('-ptr -ptc');
  }

  const stockDocs = await stockQuery.lean();

  return {
    store: serializePublicStore(store),
    stock: stockDocs.map((item) =>
      serializePublicStockItem(item, store.storeType),
    ),
  };
}

/**
 * GET /api/public/stores
 * Public directory listing of active UPFSDA-compliant stores for up.rxassure.store home.
 */
export const listPublicStores = asyncHandler(async (req, res) => {
  const filter = { isActive: true, ...buildSearchFilter(req.query) };
  if (req.query.city) {
    const cleanCity = slugify(req.query.city);
    if (cleanCity) filter.city = cleanCity;
  }

  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(req.query.limit, 10) || 50),
  );

  const stores = await Store.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  res.set('Cache-Control', 'public, max-age=60');
  res.status(200).json({
    stores: stores.map(serializePublicStore),
  });
});

/**
 * GET /api/public/stores/:city/:storeSlug
 * Primary public endpoint returning { store, stock } with strict retail privacy.
 */
export const getPublicStore = asyncHandler(async (req, res) => {
  const payload = await loadPublicStoreData(
    req.params.city,
    req.params.storeSlug,
  );
  res.set('Cache-Control', 'public, max-age=60');
  res.status(200).json(payload);
});

/**
 * GET /api/stores/:city/:storeSlug
 * Compatibility endpoint matching up.rxassure.store's direct flattened store contract.
 */
export const getPublicStoreCompat = asyncHandler(async (req, res) => {
  const { store, stock } = await loadPublicStoreData(
    req.params.city,
    req.params.storeSlug,
  );
  res.set('Cache-Control', 'public, max-age=60');
  res.status(200).json({
    ...store,
    stock,
  });
});
