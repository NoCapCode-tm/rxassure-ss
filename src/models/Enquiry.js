import mongoose from 'mongoose';

const enquirySchema = new mongoose.Schema(
  {
    referenceId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    contact: {
      type: String,
      required: true,
      trim: true,
    },
    pharmacyOrHospitalName: {
      type: String,
      default: '',
      trim: true,
    },
    serviceRequired: {
      type: String,
      default: 'Pharmacy Website',
      trim: true,
    },
    message: {
      type: String,
      default: '',
      trim: true,
    },
    consent: {
      accepted: { type: Boolean, required: true, default: false },
      acceptedAt: { type: Date, default: Date.now },
      policyVersion: { type: String, default: 'DPDP-2023-v1', trim: true },
    },
    status: {
      type: String,
      enum: ['new', 'contacted', 'resolved', 'archived'],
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

enquirySchema.index({ createdAt: -1 });

const Enquiry =
  mongoose.models.Enquiry || mongoose.model('Enquiry', enquirySchema);

export default Enquiry;
