import { Router } from 'express';
import {
  getPublicStore,
  listPublicStores,
} from '../controllers/storeController.js';

const router = Router();

router.get('/stores', listPublicStores);
router.get('/stores/:city/:storeSlug', getPublicStore);

export default router;
