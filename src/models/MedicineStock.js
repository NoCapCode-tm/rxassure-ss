import mongoose from 'mongoose';

const medicineStockSchema = new mongoose.Schema({
  storeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Store',
    required: true,
    index: true,
  },
  brandName: {
    type: String,
    required: true,
    trim: true,
  },
  genericName: {
    type: String,
    default: '',
    trim: true,
  },
  manufacturer: {
    type: String,
    default: '',
    trim: true,
  },
  category: {
    type: String,
    default: 'General Medicine',
    trim: true,
  },
  isGeneric: {
    type: Boolean,
    default: false,
  },
  packSize: {
    type: String,
    default: 'Strip of 10 Tablets',
    trim: true,
  },
  inStock: {
    type: Boolean,
    default: true,
  },
  availability: {
    type: String,
    enum: ['In Stock', 'Limited Stock', 'Out of Stock'],
    default: 'In Stock',
  },
  mrp: {
    type: Number,
    default: null,
    min: 0,
  },
  ptr: {
    type: Number,
    default: null,
    min: 0,
  },
  ptc: {
    type: Number,
    default: null,
    min: 0,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

medicineStockSchema.index({ storeId: 1, brandName: 1 });

const MedicineStock =
  mongoose.models.MedicineStock ||
  mongoose.model('MedicineStock', medicineStockSchema);

export default MedicineStock;
