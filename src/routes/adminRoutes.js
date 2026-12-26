import { Router } from 'express';
import { requireAdmin } from '../middleware/auth.js';
import { uploadStoreMedia } from '../middleware/upload.js';
import {
  createStore,
  getAdminStoreById,
  getDashboard,
  listStores,
  updateAdminStore,
} from '../controllers/storeController.js';
import {
  getStoreStock,
  upsertStoreStock,
} from '../controllers/stockController.js';

const router = Router();

router.use(requireAdmin);

router.get('/dashboard', getDashboard);
router.get('/stores', listStores);
router.post('/stores', uploadStoreMedia, createStore);
router.get('/stores/:id', getAdminStoreById);
router.patch('/stores/:id', uploadStoreMedia, updateAdminStore);
router.get('/stores/:id/stock', getStoreStock);
router.post('/stores/:id/stock', upsertStoreStock);

export default router;
