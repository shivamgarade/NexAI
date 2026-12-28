import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { auth } from '../middleware/auth.js';
import { creditCheck } from '../middleware/creditCheck.js';
import { validate } from '../middleware/validate.js';
import { env } from '../config/env.js';
import {
  generateImageSchema,
  listImagesQuerySchema,
  imageIdParamSchema,
  saveImageToLibrarySchema,
} from '../validators/image.validator.js';
import {
  getImageStatus,
  generateImage,
  listImages,
  saveImageToLibrary,
  deleteImage,
} from '../controllers/image.controller.js';

const router = Router();

const imageLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many image generation requests. Please wait a moment and try again.',
      details: null,
    },
  },
});

/**
 * Enforces creditCheck strictly when the paid Gemini image engine is requested.
 * Free-tier engines (Cloudflare Workers AI, NVIDIA Build NIM) bypass the 402 wallet gate,
 * mirroring the Edge Neural TTS policy in ADR-030.
 */
function paidImageCreditCheck(req, res, next) {
  const requested = req.body?.provider || 'auto';
  const effective = requested === 'auto' ? env.IMAGE_PROVIDER || 'auto' : requested;
  if (effective === 'gemini') {
    return creditCheck(req, res, next);
  }
  return next();
}

router.use(auth);

router.get('/status', getImageStatus);
router.get('/', validate({ query: listImagesQuerySchema }), listImages);
router.post(
  '/generate',
  imageLimiter,
  validate({ body: generateImageSchema }),
  paidImageCreditCheck,
  generateImage,
);
router.post(
  '/:id/save-to-library',
  validate({ params: imageIdParamSchema, body: saveImageToLibrarySchema }),
  saveImageToLibrary,
);
router.delete('/:id', validate({ params: imageIdParamSchema }), deleteImage);

export default router;
