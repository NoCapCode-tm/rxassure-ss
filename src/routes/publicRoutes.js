import { Router } from 'express';
import { getPublicStore } from '../controllers/storeController.js';

const router = Router();

router.get('/stores/:city/:storeSlug', getPublicStore);

export default router;
