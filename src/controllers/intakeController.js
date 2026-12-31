import crypto from 'node:crypto';
import mongoose from 'mongoose';
import DraftRequest from '../models/DraftRequest.js';
import Enquiry from '../models/Enquiry.js';
import { uploadBufferToCloudinary } from '../config/cloudinary.js';
import { AppError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { escapeRegex, isValidHttpUrl, parseBoolean } from '../utils/storeHelpers.js';

const VALID_PHARMACY_TYPES = new Set(['retail', 'hospital', 'wholesale']);
const VALID_DELIVERY_CHANNELS = new Set(['whatsapp', 'email', 'both']);
const VALID_DRAFT_STATUSES = new Set([
  'new',
  'in_progress',
  'draft_sent',
  'converted',
  'archived',
]);
const VALID_ENQUIRY_STATUSES = new Set([
  'new',
  'contacted',
  'resolved',
  'archived',
]);

function generateReferenceId(prefix) {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${randPart}`;
}

function validateOptionalImageUrl(value, label) {
  if (!value) return '';
  const trimmed = String(value).trim();
  if (!trimmed) return '';
  if (!isValidHttpUrl(trimmed)) {
    throw new AppError(
      400,
      `${label} must be a valid HTTP(S) URL. Inline Base64 images are not allowed.`,
    );
  }
  return trimmed;
}

/**
 * POST /api/public/intake/upload
 * Public image upload for the 5-step pharmacy draft request wizard (up to 10 MB).
 */
export const uploadPublicIntakeImage = asyncHandler(async (req, res) => {
  if (!req.file || !req.file.buffer) {
    throw new AppError(400, 'Please select a JPG, PNG, or WebP image file.');
  }
  const category = String(req.body?.category || 'intake').trim().toLowerCase();
  const uploaded = await uploadBufferToCloudinary(req.file.buffer, { category });
  res.status(201).json(uploaded);
});

/**
 * POST /api/public/draft-requests
 * Saves a 5-step website draft request from the public landing page to MongoDB.
 */
export const createDraftRequest = asyncHandler(async (req, res) => {
  const body = req.body || {};

  const fullName = String(body.fullName ?? body.owner?.fullName ?? '').trim();
  const mobileDigits = String(
    body.mobileNumber ?? body.owner?.mobileNumber ?? '',
  )
    .replace(/\D/g, '')
    .slice(-10);
  const whatsappRaw = String(
    body.whatsappNumber ?? body.owner?.whatsappNumber ?? '',
  )
    .replace(/\D/g, '')
    .slice(-10);
  const email = String(body.email ?? body.owner?.email ?? '')
    .trim()
    .toLowerCase();

  if (!fullName) {
    throw new AppError(400, 'Owner full name is required.');
  }
  if (!/^[6-9]\d{9}$/.test(mobileDigits)) {
    throw new AppError(
      400,
      'Please enter a valid 10-digit Indian mobile number.',
    );
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError(400, 'Please enter a valid email address.');
  }

  const pharmacyName = String(
    body.pharmacyName ?? body.pharmacy?.pharmacyName ?? '',
  ).trim();
  const rawType = String(
    body.pharmacyType ?? body.pharmacy?.pharmacyType ?? 'retail',
  )
    .trim()
    .toLowerCase();
  const pharmacyType = VALID_PHARMACY_TYPES.has(rawType) ? rawType : 'retail';
  const city = String(body.city ?? body.pharmacy?.city ?? '').trim();
  const state = String(
    body.state ?? body.pharmacy?.state ?? 'Uttar Pradesh',
  ).trim();
  const fullAddress = String(
    body.fullAddress ?? body.pharmacy?.fullAddress ?? '',
  ).trim();
  const drugLicenseNumber = String(
    body.drugLicenseNumber ?? body.pharmacy?.drugLicenseNumber ?? '',
  ).trim();

  if (!pharmacyName) {
    throw new AppError(400, 'Pharmacy or hospital name is required.');
  }
  if (!city) {
    throw new AppError(400, 'City name is required.');
  }
  if (!fullAddress || fullAddress.length < 5) {
    throw new AppError(400, 'Full pharmacy address is required.');
  }

  const rawDelivery = String(body.deliveryChannel || 'whatsapp')
    .trim()
    .toLowerCase();
  const deliveryChannel = VALID_DELIVERY_CHANNELS.has(rawDelivery)
    ? rawDelivery
    : 'whatsapp';

  const consentAccepted = parseBoolean(
    body.consentAccepted ?? body.consent?.accepted,
    false,
  );
  if (!consentAccepted) {
    throw new AppError(
      400,
      'Please confirm consent to be contacted by RxAssure under the DPDP Act 2023 notice.',
    );
  }

  const storefrontImageUrl = validateOptionalImageUrl(
    body.storefrontImageUrl ?? body.images?.storefrontImageUrl,
    'storefrontImageUrl',
  );
  const interiorImageUrl = validateOptionalImageUrl(
    body.interiorImageUrl ?? body.images?.interiorImageUrl,
    'interiorImageUrl',
  );
  const logoImageUrl = validateOptionalImageUrl(
    body.logoImageUrl ?? body.images?.logoImageUrl,
    'logoImageUrl',
  );
  const ownerPharmacistImageUrl = validateOptionalImageUrl(
    body.ownerPharmacistImageUrl ?? body.images?.ownerPharmacistImageUrl,
    'ownerPharmacistImageUrl',
  );

  const doc = await DraftRequest.create({
    referenceId: generateReferenceId('RXD'),
    owner: {
      fullName,
      mobileNumber: mobileDigits,
      whatsappNumber: whatsappRaw || mobileDigits,
      email,
    },
    pharmacy: {
      pharmacyName,
      pharmacyType,
      city,
      state: state || 'Uttar Pradesh',
      fullAddress,
      drugLicenseNumber,
    },
    images: {
      storefrontImageUrl,
      interiorImageUrl,
      logoImageUrl,
      ownerPharmacistImageUrl,
    },
    deliveryChannel,
    requirements: {
      notes: String(body.notes ?? body.requirements?.notes ?? '').trim(),
      preferredTemplateId: String(
        body.preferredTemplateId ?? body.requirements?.preferredTemplateId ?? '',
      ).trim(),
      preferredColorTheme: String(
        body.preferredColorTheme ?? body.requirements?.preferredColorTheme ?? '',
      ).trim(),
      pricingPlan: String(
        body.pricingPlan ?? body.requirements?.pricingPlan ?? '',
      ).trim(),
    },
    consent: {
      accepted: true,
      acceptedAt: new Date(),
      policyVersion: 'DPDP-2023-v1',
    },
    status: 'new',
  });

  res.status(201).json({
    message: 'Website draft request saved successfully.',
    draftRequest: {
      id: String(doc._id),
      referenceId: doc.referenceId,
      status: doc.status,
      deliveryChannel: doc.deliveryChannel,
      createdAt: doc.createdAt,
    },
  });
});

/**
 * POST /api/public/enquiries
 * Saves general enquiry form data from the RxAssure website to MongoDB.
 */
export const createEnquiry = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim();
  const contact = String(body.contact || '').trim();
  const pharmacyOrHospitalName = String(
    body.pharmacyOrHospitalName || '',
  ).trim();
  const serviceRequired =
    String(body.serviceRequired || 'Pharmacy Website').trim() ||
    'Pharmacy Website';
  const message = String(body.message || '').trim();
  const consentAccepted = parseBoolean(
    body.consentAccepted ?? body.consent?.accepted,
    true,
  );

  if (!name) {
    throw new AppError(400, 'Your name is required.');
  }
  if (!contact || contact.length < 5) {
    throw new AppError(400, 'Phone number or email address is required.');
  }
  if (!consentAccepted) {
    throw new AppError(
      400,
      'Please accept the DPDP Act 2023 contact consent to submit your enquiry.',
    );
  }

  const doc = await Enquiry.create({
    referenceId: generateReferenceId('RXE'),
    name,
    contact,
    pharmacyOrHospitalName,
    serviceRequired,
    message,
    consent: {
      accepted: true,
      acceptedAt: new Date(),
      policyVersion: 'DPDP-2023-v1',
    },
    status: 'new',
  });

  res.status(201).json({
    message: 'Enquiry received. Our team will reach out shortly.',
    enquiry: {
      id: String(doc._id),
      referenceId: doc.referenceId,
      status: doc.status,
      createdAt: doc.createdAt,
    },
  });
});

/**
 * GET /api/admin/draft-requests
 * Lists submitted website draft requests for ctrl.rxassure.store.
 */
export const listDraftRequests = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(req.query.limit, 10) || 50),
  );
  const skip = (page - 1) * limit;

  const filter = {};
  const status = String(req.query.status || '').trim().toLowerCase();
  const pharmacyType = String(req.query.pharmacyType || '')
    .trim()
    .toLowerCase();
  const search = String(req.query.search || '').trim();

  if (VALID_DRAFT_STATUSES.has(status)) {
    filter.status = status;
  }
  if (VALID_PHARMACY_TYPES.has(pharmacyType)) {
    filter['pharmacy.pharmacyType'] = pharmacyType;
  }
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { referenceId: regex },
      { 'owner.fullName': regex },
      { 'owner.mobileNumber': regex },
      { 'owner.email': regex },
      { 'pharmacy.pharmacyName': regex },
      { 'pharmacy.city': regex },
      { 'pharmacy.drugLicenseNumber': regex },
    ];
  }

  const [facetCounts, total, items] = await Promise.all([
    DraftRequest.aggregate([
      {
        $facet: {
          total: [{ $count: 'count' }],
          new: [{ $match: { status: 'new' } }, { $count: 'count' }],
          in_progress: [
            { $match: { status: 'in_progress' } },
            { $count: 'count' },
          ],
          draft_sent: [
            { $match: { status: 'draft_sent' } },
            { $count: 'count' },
          ],
          converted: [
            { $match: { status: 'converted' } },
            { $count: 'count' },
          ],
        },
      },
    ]),
    DraftRequest.countDocuments(filter),
    DraftRequest.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  const counts = facetCounts[0] || {};
  res.status(200).json({
    stats: {
      total: counts.total?.[0]?.count || 0,
      newCount: counts.new?.[0]?.count || 0,
      inProgressCount: counts.in_progress?.[0]?.count || 0,
      draftSentCount: counts.draft_sent?.[0]?.count || 0,
      convertedCount: counts.converted?.[0]?.count || 0,
    },
    draftRequests: items.map((doc) => ({
      ...doc,
      id: String(doc._id),
    })),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

/**
 * PATCH /api/admin/draft-requests/:id
 * Updates status or internal admin notes on a draft request.
 */
export const updateDraftRequest = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'Invalid draft request ID.');
  }

  const doc = await DraftRequest.findById(id);
  if (!doc) {
    throw new AppError(404, 'Draft request not found.');
  }

  const body = req.body || {};
  if (body.status !== undefined) {
    const nextStatus = String(body.status).trim().toLowerCase();
    if (!VALID_DRAFT_STATUSES.has(nextStatus)) {
      throw new AppError(400, 'Invalid draft request status.');
    }
    doc.status = nextStatus;
  }
  if (body.adminNotes !== undefined) {
    doc.adminNotes = String(body.adminNotes || '').trim();
  }

  await doc.save();

  res.status(200).json({
    draftRequest: {
      ...doc.toObject(),
      id: String(doc._id),
    },
  });
});

/**
 * GET /api/admin/enquiries
 * Lists website enquiries for ctrl.rxassure.store.
 */
export const listEnquiries = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(req.query.limit, 10) || 50),
  );
  const skip = (page - 1) * limit;

  const filter = {};
  const status = String(req.query.status || '').trim().toLowerCase();
  const search = String(req.query.search || '').trim();

  if (VALID_ENQUIRY_STATUSES.has(status)) {
    filter.status = status;
  }
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { referenceId: regex },
      { name: regex },
      { contact: regex },
      { pharmacyOrHospitalName: regex },
      { serviceRequired: regex },
      { message: regex },
    ];
  }

  const [facetCounts, total, items] = await Promise.all([
    Enquiry.aggregate([
      {
        $facet: {
          total: [{ $count: 'count' }],
          new: [{ $match: { status: 'new' } }, { $count: 'count' }],
          contacted: [
            { $match: { status: 'contacted' } },
            { $count: 'count' },
          ],
          resolved: [{ $match: { status: 'resolved' } }, { $count: 'count' }],
        },
      },
    ]),
    Enquiry.countDocuments(filter),
    Enquiry.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  const counts = facetCounts[0] || {};
  res.status(200).json({
    stats: {
      total: counts.total?.[0]?.count || 0,
      newCount: counts.new?.[0]?.count || 0,
      contactedCount: counts.contacted?.[0]?.count || 0,
      resolvedCount: counts.resolved?.[0]?.count || 0,
    },
    enquiries: items.map((doc) => ({
      ...doc,
      id: String(doc._id),
    })),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

/**
 * PATCH /api/admin/enquiries/:id
 * Updates status or internal admin notes on an enquiry.
 */
export const updateEnquiry = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'Invalid enquiry ID.');
  }

  const doc = await Enquiry.findById(id);
  if (!doc) {
    throw new AppError(404, 'Enquiry not found.');
  }

  const body = req.body || {};
  if (body.status !== undefined) {
    const nextStatus = String(body.status).trim().toLowerCase();
    if (!VALID_ENQUIRY_STATUSES.has(nextStatus)) {
      throw new AppError(400, 'Invalid enquiry status.');
    }
    doc.status = nextStatus;
  }
  if (body.adminNotes !== undefined) {
    doc.adminNotes = String(body.adminNotes || '').trim();
  }

  await doc.save();

  res.status(200).json({
    enquiry: {
      ...doc.toObject(),
      id: String(doc._id),
    },
  });
});
