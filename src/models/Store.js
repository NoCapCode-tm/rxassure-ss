import mongoose from 'mongoose';
import {
  COLOR_THEME_IDS,
  STORE_TYPES,
  TEMPLATE_IDS,
  isValidHttpUrl,
} from '../utils/storeHelpers.js';

const storeSchema = new mongoose.Schema(
  {
    storeType: {
      type: String,
      enum: STORE_TYPES,
      required: true,
    },
    storeName: {
      type: String,
      required: true,
      trim: true,
    },
    stateCode: {
      type: String,
      default: 'up',
      lowercase: true,
      trim: true,
    },
    city: {
      type: String,
      default: 'agra',
      lowercase: true,
      trim: true,
    },
    cityDisplay: {
      type: String,
      default: '',
      trim: true,
    },
    locality: {
      type: String,
      required: true,
      trim: true,
    },
    storeSlug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    slugLocked: {
      type: Boolean,
      default: true,
    },
    address: {
      type: String,
      required: true,
      trim: true,
    },
    postalCode: {
      type: String,
      default: '',
      trim: true,
    },
    coordinates: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    registeredMobile: {
      type: String,
      required: true,
      match: /^[6-9]\d{9}$/,
    },
    timings: {
      type: String,
      default: '',
      trim: true,
    },
    establishedYear: {
      type: String,
      default: '',
      trim: true,
    },
    gstNumber: {
      type: String,
      default: '',
      trim: true,
      uppercase: true,
    },
    drugLicenseNumber: {
      type: String,
      required: true,
      trim: true,
    },
    drugLicenseForm20: {
      type: String,
      default: '',
      trim: true,
    },
    drugLicenseForm21: {
      type: String,
      default: '',
      trim: true,
    },
    licenseHolderName: {
      type: String,
      required: true,
      trim: true,
    },
    licenseIssuedBy: {
      type: String,
      default: 'Licensing Authority, FSDA Uttar Pradesh',
      trim: true,
    },
    licenseValidTill: {
      type: Date,
      required: true,
    },
    pharmacistName: {
      type: String,
      required: true,
      trim: true,
    },
    pharmacistQualification: {
      type: String,
      default: 'Registered Pharmacist',
      trim: true,
    },
    pharmacistRegNumber: {
      type: String,
      required: true,
      trim: true,
    },
    pharmacistPhotoUrl: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator: isValidHttpUrl,
        message:
          'pharmacistPhotoUrl must be a valid HTTP(S) URL (Base64 data URIs are not permitted).',
      },
    },
    storeImageUrl: {
      type: String,
      default: '',
      trim: true,
      validate: {
        validator: (val) => !val || isValidHttpUrl(val),
        message:
          'storeImageUrl must be a valid HTTP(S) URL (Base64 data URIs are not permitted).',
      },
    },
    ownerImageUrl: {
      type: String,
      default: '',
      trim: true,
      validate: {
        validator: (val) => !val || isValidHttpUrl(val),
        message:
          'ownerImageUrl must be a valid HTTP(S) URL (Base64 data URIs are not permitted).',
      },
    },
    templateId: {
      type: String,
      enum: TEMPLATE_IDS,
      default: 'classic-medical',
    },
    colorTheme: {
      type: String,
      enum: COLOR_THEME_IDS,
      default: 'clinical-emerald',
    },
    lastStockUpdatedAt: {
      type: Date,
      default: Date.now,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  },
);

storeSchema.index({ stateCode: 1, city: 1, storeSlug: 1 }, { unique: true });
storeSchema.index({ createdAt: -1 });

const Store = mongoose.models.Store || mongoose.model('Store', storeSchema);

export default Store;
