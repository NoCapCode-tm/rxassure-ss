export const STORE_TYPES = ['retail', 'hospital'];

export const TEMPLATE_IDS = [
  'classic-medical',
  'hospital-clinical',
  'modern-trust',
  'compact-ledger',
  'hindi-bilingual',
  'wellness-apothecary',
];

export const COLOR_THEME_IDS = [
  'clinical-emerald',
  'trust-navy',
  'sterile-teal',
  'apothecary-indigo',
  'warm-slate',
  'sapphire-pharmacy',
  // Compatibility aliases sent by ctrl.rxassure
  'emerald',
  'royal-blue',
  'clinical-teal',
  'deep-indigo',
  'slate-charcoal',
  'trust-maroon',
];

const PUBLIC_THEME_MAP = {
  emerald: 'clinical-emerald',
  'royal-blue': 'trust-navy',
  'clinical-teal': 'sterile-teal',
  'deep-indigo': 'apothecary-indigo',
  'slate-charcoal': 'warm-slate',
  'trust-maroon': 'warm-slate',
};

/**
 * Normalizes names and path segments into URL-safe lowercase hyphenated slugs.
 */
export function slugify(value = '') {
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

/**
 * Escapes special RegExp metacharacters for safe search queries.
 */
export function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Validates HTTP(S) URLs and strictly rejects inline Base64 data URIs.
 */
export function isValidHttpUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase().startsWith('data:')) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function parseBoolean(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
  }
  if (typeof value === 'number') return value !== 0;
  return fallback;
}

export function parseOptionalNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function titleCase(value = '') {
  return String(value)
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export function extractPinCode(address = '') {
  const match = String(address).match(/\b([1-9]\d{5})\b/);
  return match ? match[1] : '';
}

/**
 * Splits combined Form 20 / Form 21 licence strings when formatted with spaced slashes or ampersands.
 */
export function splitDrugLicenseForms(store) {
  if (store.drugLicenseForm20 && store.drugLicenseForm21) {
    return {
      form20: store.drugLicenseForm20,
      form21: store.drugLicenseForm21,
    };
  }

  const raw = String(store.drugLicenseNumber || '').trim();
  const parts = raw.split(/\s+[\/&]\s+|\s*&\s*/).filter(Boolean);
  if (parts.length >= 2) {
    return {
      form20: store.drugLicenseForm20 || parts[0],
      form21: store.drugLicenseForm21 || parts[1],
    };
  }

  return {
    form20: store.drugLicenseForm20 || raw,
    form21: store.drugLicenseForm21 || raw,
  };
}

export function resolveStorefrontTheme(colorTheme) {
  return PUBLIC_THEME_MAP[colorTheme] || colorTheme || 'clinical-emerald';
}

export function buildLiveUrl(city, storeSlug) {
  const baseUrl = String(
    process.env.PUBLIC_STOREFRONT_BASE_URL || 'https://up.rxassure.store',
  ).replace(/\/+$/, '');
  return `${baseUrl}/${slugify(city)}/${slugify(storeSlug)}`;
}

/**
 * Serializes a Store document for ctrl.rxassure.store superadmin responses.
 */
export function serializeAdminStore(store) {
  const doc = store?.toObject ? store.toObject() : store;
  const id = String(doc._id);

  return {
    id,
    _id: id,
    storeType: doc.storeType,
    storeName: doc.storeName,
    stateCode: doc.stateCode,
    city: doc.city,
    cityDisplay: doc.cityDisplay || titleCase(doc.city),
    locality: doc.locality,
    storeSlug: doc.storeSlug,
    slugLocked: Boolean(doc.slugLocked),
    address: doc.address,
    postalCode: doc.postalCode || extractPinCode(doc.address),
    registeredMobile: doc.registeredMobile,
    gstNumber: doc.gstNumber || '',
    drugLicenseNumber: doc.drugLicenseNumber,
    drugLicenseForm20: doc.drugLicenseForm20 || '',
    drugLicenseForm21: doc.drugLicenseForm21 || '',
    licenseHolderName: doc.licenseHolderName,
    licenseIssuedBy: doc.licenseIssuedBy || '',
    licenseValidTill: doc.licenseValidTill,
    pharmacistName: doc.pharmacistName,
    pharmacistQualification: doc.pharmacistQualification || '',
    pharmacistRegNumber: doc.pharmacistRegNumber,
    pharmacistPhotoUrl: doc.pharmacistPhotoUrl,
    storeImageUrl: doc.storeImageUrl || '',
    ownerImageUrl: doc.ownerImageUrl || doc.pharmacistPhotoUrl || '',
    timings: doc.timings || '',
    establishedYear: doc.establishedYear || '',
    templateId: doc.templateId,
    colorTheme: doc.colorTheme,
    lastStockUpdatedAt: doc.lastStockUpdatedAt,
    isActive: Boolean(doc.isActive),
    liveUrl: buildLiveUrl(doc.city, doc.storeSlug),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * Serializes a Store document for up.rxassure.store public responses.
 * Includes both nested UPFSDA objects (drugLicense, pharmacist) and flat fields.
 */
export function serializePublicStore(store) {
  const doc = store?.toObject ? store.toObject() : store;
  const id = String(doc._id);
  const { form20, form21 } = splitDrugLicenseForms(doc);
  const isHospital = doc.storeType === 'hospital';

  const payload = {
    id,
    storeId: id,
    storeType: doc.storeType,
    storeName: doc.storeName,
    stateCode: doc.stateCode,
    city: doc.cityDisplay || titleCase(doc.city),
    citySlug: doc.city,
    locality: doc.locality,
    storeSlug: doc.storeSlug,
    postalCode: doc.postalCode || extractPinCode(doc.address),
    address: doc.address,
    registeredMobile: doc.registeredMobile,
    phone: doc.registeredMobile ? `+91 ${doc.registeredMobile}` : '',
    timings:
      doc.timings ||
      (isHospital
        ? '24×7 Emergency & Inpatient Formulary'
        : '09:00 AM – 10:00 PM (Open Daily)'),
    establishedYear: doc.establishedYear || undefined,
    storeImageUrl: doc.storeImageUrl || '',
    ownerImageUrl: doc.ownerImageUrl || doc.pharmacistPhotoUrl || '',
    pharmacistPhotoUrl: doc.pharmacistPhotoUrl,
    drugLicenseNumber: doc.drugLicenseNumber,
    licenseHolderName: doc.licenseHolderName,
    licenseValidTill: doc.licenseValidTill,
    pharmacistName: doc.pharmacistName,
    pharmacistRegNumber: doc.pharmacistRegNumber,
    drugLicense: {
      form20,
      form21,
      holderName: doc.licenseHolderName,
      issuedBy: doc.licenseIssuedBy || 'Licensing Authority, FSDA Uttar Pradesh',
      validUntil: doc.licenseValidTill,
    },
    pharmacist: {
      name: doc.pharmacistName,
      qualification: doc.pharmacistQualification || 'Registered Pharmacist',
      uppcRegNo: doc.pharmacistRegNumber,
      photoUrl: doc.pharmacistPhotoUrl,
    },
    templateId: doc.templateId,
    colorTheme: resolveStorefrontTheme(doc.colorTheme),
    lastStockUpdatedAt: doc.lastStockUpdatedAt,
    isActive: Boolean(doc.isActive),
  };

  if (
    doc.coordinates &&
    typeof doc.coordinates.lat === 'number' &&
    typeof doc.coordinates.lng === 'number'
  ) {
    payload.coordinates = {
      lat: doc.coordinates.lat,
      lng: doc.coordinates.lng,
    };
  }

  return payload;
}

/**
 * Enforces UPFSDA Retail vs Hospital compliance on medicine stock items.
 * Retail items MUST NEVER expose ptr or ptc fields.
 */
export function serializePublicStockItem(item, storeType) {
  const doc = item?.toObject ? item.toObject() : item;
  const availability =
    doc.availability || (doc.inStock === false ? 'Out of Stock' : 'In Stock');
  const inStock =
    typeof doc.inStock === 'boolean'
      ? doc.inStock
      : availability !== 'Out of Stock';

  const base = {
    id: String(doc._id),
    brandName: doc.brandName,
    genericName: doc.genericName || '',
    manufacturer: doc.manufacturer || '',
    category: doc.category || 'General Medicine',
    isGeneric: Boolean(doc.isGeneric),
    packSize: doc.packSize || 'Strip of 10 Tablets',
    inStock,
    availability,
    updatedAt: doc.updatedAt,
  };

  if (storeType === 'hospital') {
    return {
      ...base,
      ptr: doc.ptr ?? null,
      ptc: doc.ptc ?? null,
    };
  }

  return {
    ...base,
    mrp: doc.mrp ?? null,
  };
}
