import { Router } from 'express';
import {
  getPublicStore,
  listPublicStores,
} from '../controllers/storeController.js';
import {
  createDraftRequest,
  createEnquiry,
  uploadPublicIntakeImage,
} from '../controllers/intakeController.js';
import { uploadIntakeImage } from '../middleware/upload.js';

const router = Router();

router.get('/stores', listPublicStores);
router.get('/stores/:city/:storeSlug', getPublicStore);

router.post('/intake/upload', uploadIntakeImage, uploadPublicIntakeImage);
router.post('/draft-requests', createDraftRequest);
router.post('/enquiries', createEnquiry);

export default router;
