import mongoose from 'mongoose';

const draftRequestSchema = new mongoose.Schema(
  {
    referenceId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    owner: {
      fullName: { type: String, required: true, trim: true },
      mobileNumber: { type: String, required: true, trim: true },
      whatsappNumber: { type: String, default: '', trim: true },
      email: { type: String, default: '', lowercase: true, trim: true },
    },
    pharmacy: {
      pharmacyName: { type: String, required: true, trim: true },
      pharmacyType: {
        type: String,
        enum: ['retail', 'hospital', 'wholesale'],
        default: 'retail',
      },
      city: { type: String, required: true, trim: true },
      state: { type: String, default: 'Uttar Pradesh', trim: true },
      fullAddress: { type: String, required: true, trim: true },
      drugLicenseNumber: { type: String, default: '', trim: true },
    },
    images: {
      storefrontImageUrl: { type: String, default: '', trim: true },
      interiorImageUrl: { type: String, default: '', trim: true },
      logoImageUrl: { type: String, default: '', trim: true },
      ownerPharmacistImageUrl: { type: String, default: '', trim: true },
    },
    deliveryChannel: {
      type: String,
      enum: ['whatsapp', 'email', 'both'],
      default: 'whatsapp',
    },
    requirements: {
      notes: { type: String, default: '', trim: true },
      preferredTemplateId: { type: String, default: '', trim: true },
      preferredColorTheme: { type: String, default: '', trim: true },
      pricingPlan: { type: String, default: '', trim: true },
    },
    consent: {
      accepted: { type: Boolean, required: true, default: false },
      acceptedAt: { type: Date, default: Date.now },
      policyVersion: { type: String, default: 'DPDP-2023-v1', trim: true },
    },
    status: {
      type: String,
      enum: ['new', 'in_progress', 'draft_sent', 'converted', 'archived'],
      default: 'new',
      index: true,
    },
    adminNotes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
  },
);

draftRequestSchema.index({ createdAt: -1 });
draftRequestSchema.index({
  'pharmacy.pharmacyName': 'text',
  'pharmacy.city': 'text',
  'owner.fullName': 'text',
  referenceId: 'text',
});

const DraftRequest =
  mongoose.models.DraftRequest ||
  mongoose.model('DraftRequest', draftRequestSchema);

export default DraftRequest;
