import mongoose from 'mongoose';
import Store from '../models/Store.js';
import MedicineStock from '../models/MedicineStock.js';
import { AppError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  parseBoolean,
  parseOptionalNumber,
  serializePublicStockItem,
} from '../utils/storeHelpers.js';

const VALID_AVAILABILITY = new Set([
  'In Stock',
  'Limited Stock',
  'Out of Stock',
]);

function normalizeStockInput(rawItem, index, storeType, now) {
  if (!rawItem || typeof rawItem !== 'object') {
    throw new AppError(400, `Stock item at index ${index} must be an object.`);
  }

  const brandName = String(rawItem.brandName || rawItem.medicineName || '').trim();
  if (!brandName) {
    throw new AppError(400, `Stock item at index ${index} is missing brandName.`);
  }

  let availability = rawItem.availability;
  let inStock;

  if (availability && VALID_AVAILABILITY.has(availability)) {
    inStock =
      rawItem.inStock !== undefined
        ? parseBoolean(rawItem.inStock, availability !== 'Out of Stock')
        : availability !== 'Out of Stock';
  } else {
    inStock =
      rawItem.inStock !== undefined ? parseBoolean(rawItem.inStock, true) : true;
    availability = inStock ? 'In Stock' : 'Out of Stock';
  }

  const mrp = parseOptionalNumber(rawItem.mrp);
  const ptr = parseOptionalNumber(rawItem.ptr);
  const ptc = parseOptionalNumber(rawItem.ptc);

  for (const [label, num] of [
    ['mrp', mrp],
    ['ptr', ptr],
    ['ptc', ptc],
  ]) {
    if (num !== null && num < 0) {
      throw new AppError(
        400,
        `Stock item "${brandName}" cannot have negative ${label}.`,
      );
    }
  }

  const isHospital = storeType === 'hospital';

  return {
    brandName,
    genericName: String(rawItem.genericName || rawItem.saltName || '').trim(),
    manufacturer: String(rawItem.manufacturer || '').trim(),
    category: String(rawItem.category || 'General Medicine').trim(),
    isGeneric: parseBoolean(rawItem.isGeneric, false),
    packSize: String(rawItem.packSize || 'Strip of 10 Tablets').trim(),
    inStock,
    availability,
    mrp: isHospital ? null : mrp,
    ptr: isHospital ? ptr : null,
    ptc: isHospital ? ptc : null,
    updatedAt: now,
  };
}

/**
 * GET /api/admin/stores/:id/stock
 * Returns current medicine stock for an onboarded pharmacy.
 */
export const getStoreStock = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'Invalid store ID.');
  }

  const store = await Store.findById(id).lean();
  if (!store) {
    throw new AppError(404, 'Store not found.');
  }

  const items = await MedicineStock.find({ storeId: store._id })
    .sort({ brandName: 1 })
    .lean();

  res.status(200).json({
    storeId: String(store._id),
    storeType: store.storeType,
    lastStockUpdatedAt: store.lastStockUpdatedAt,
    stock: items.map((item) => serializePublicStockItem(item, store.storeType)),
  });
});

/**
 * POST /api/admin/stores/:id/stock
 * Bulk replaces (default) or upserts weekly medicine stock and stamps store.lastStockUpdatedAt.
 */
export const upsertStoreStock = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'Invalid store ID.');
  }

  const store = await Store.findById(id);
  if (!store) {
    throw new AppError(404, 'Store not found.');
  }

  const rawItems = req.body?.items ?? req.body?.stock;
  if (!Array.isArray(rawItems)) {
    throw new AppError(400, 'Request body must contain an items array.');
  }

  const now = new Date();
  const normalizedItems = rawItems.map((item, idx) => ({
    ...normalizeStockInput(item, idx, store.storeType, now),
    storeId: store._id,
    _inputId: item?._id || item?.id || null,
  }));

  const mode = String(req.body?.mode || req.query?.mode || 'replace')
    .trim()
    .toLowerCase();

  if (mode === 'upsert') {
    if (normalizedItems.length > 0) {
      const bulkOps = normalizedItems.map(({ _inputId, ...doc }) => {
        const filter =
          _inputId && mongoose.isValidObjectId(_inputId)
            ? { _id: _inputId, storeId: store._id }
            : { storeId: store._id, brandName: doc.brandName };
        return {
          updateOne: {
            filter,
            update: { $set: doc },
            upsert: true,
          },
        };
      });
      await MedicineStock.bulkWrite(bulkOps, { ordered: true });
    }
  } else {
    const docsToInsert = normalizedItems.map(({ _inputId, ...doc }) => doc);
    await MedicineStock.deleteMany({ storeId: store._id });
    if (docsToInsert.length > 0) {
      await MedicineStock.insertMany(docsToInsert, { ordered: true });
    }
  }

  store.lastStockUpdatedAt = now;
  await store.save();

  const savedItems = await MedicineStock.find({ storeId: store._id })
    .sort({ brandName: 1 })
    .lean();

  res.status(200).json({
    storeId: String(store._id),
    storeType: store.storeType,
    lastStockUpdatedAt: store.lastStockUpdatedAt,
    count: savedItems.length,
    stock: savedItems.map((item) =>
      serializePublicStockItem(item, store.storeType),
    ),
  });
});
