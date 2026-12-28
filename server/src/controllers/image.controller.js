import { GeneratedImage } from '../models/GeneratedImage.js';
import { LibraryItem } from '../models/LibraryItem.js';
import { imageGenService } from '../services/imageGen.service.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Returns available image providers, free-tier quota telemetry, and supported aspect ratios.
 * GET /api/images/status
 */
export const getImageStatus = asyncHandler(async (_req, res) => {
  const status = await imageGenService.getStatus();
  res.status(200).json({ data: status });
});

/**
 * Generates an image using the configured provider hierarchy (free tiers first) and persists metadata.
 * POST /api/images/generate
 */
export const generateImage = asyncHandler(async (req, res) => {
  const { prompt, aspectRatio, provider, steps, seed, chatId } = req.body;
  const resolvedProvider =
    !provider || provider === 'auto'
      ? req.user.settings?.imageProvider || 'auto'
      : provider;
  const resolvedRatio = aspectRatio || req.user.settings?.imageAspectRatio || '1:1';

  const { image, creditsDeducted, creditsRemaining } = await imageGenService.generateAndStore({
    userId: req.user._id,
    prompt,
    aspectRatio: resolvedRatio,
    provider: resolvedProvider,
    steps,
    seed: seed ?? undefined,
    chatId: chatId || null,
  });

  const status = await imageGenService.getStatus();

  res.status(201).json({
    data: {
      image,
      creditsDeducted,
      creditsRemaining,
    },
    meta: {
      provider: image.provider,
      fallbackFrom: image.fallbackFrom,
      cloudflareQuota: status.providers.find((p) => p.id === 'cloudflare')?.quota || null,
    },
  });
});

/**
 * Lists generated images scoped strictly to the authenticated user.
 * GET /api/images
 */
export const listImages = asyncHandler(async (req, res) => {
  const { page = 1, limit = 24, provider } = req.query;
  const filter = { userId: req.user._id };
  if (provider) {
    filter.provider = provider;
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    GeneratedImage.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    GeneratedImage.countDocuments(filter),
  ]);

  res.status(200).json({
    data: items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

/**
 * Explicitly saves a generated image to the user's Library (Suggest -> Review -> Confirm pattern).
 * POST /api/images/:id/save-to-library
 */
export const saveImageToLibrary = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { title, tags } = req.body || {};

  const image = await GeneratedImage.findOne({ _id: id, userId: req.user._id });
  if (!image) {
    throw new ApiError(404, 'IMAGE_NOT_FOUND', 'Generated image not found');
  }

  if (image.libraryItemId) {
    const existing = await LibraryItem.findOne({
      _id: image.libraryItemId,
      userId: req.user._id,
    }).lean();
    if (existing) {
      return res.status(200).json({
        data: { image, libraryItem: existing, alreadySaved: true },
      });
    }
  }

  const safeTitle = (title || image.prompt.slice(0, 80)).trim() || 'Generated Image';
  const ext = image.mimeType?.includes('jpeg')
    ? 'jpg'
    : image.mimeType?.includes('webp')
      ? 'webp'
      : 'png';
  const mergedTags = Array.from(
    new Set(['ai-generated', 'image', image.provider, ...(Array.isArray(tags) ? tags : [])]),
  ).map((t) => t.toLowerCase());

  const libraryItem = await LibraryItem.create({
    userId: req.user._id,
    type: 'image',
    title: safeTitle,
    summary: `Generated with ${image.provider} (${image.model}) at ${image.width}×${image.height}. Prompt: ${image.prompt}`,
    content: image.prompt,
    url: image.url,
    category: 'other',
    fileFormat: ext,
    fileName: `${safeTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40) || 'image'}.${ext}`,
    mimeType: image.mimeType || 'image/png',
    size: image.size || 0,
    tags: mergedTags,
    imageMeta: {
      provider: image.provider,
      model: image.model,
      width: image.width,
      height: image.height,
      aspectRatio: image.aspectRatio || '1:1',
      seed: image.seed ?? null,
      generatedImageId: image._id,
    },
  });

  image.libraryItemId = libraryItem._id;
  await image.save();

  res.status(201).json({
    data: {
      image,
      libraryItem,
      alreadySaved: false,
    },
  });
});

/**
 * Deletes a generated image record owned by the authenticated user.
 * DELETE /api/images/:id
 */
export const deleteImage = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const image = await GeneratedImage.findOneAndDelete({ _id: id, userId: req.user._id });
  if (!image) {
    throw new ApiError(404, 'IMAGE_NOT_FOUND', 'Generated image not found');
  }

  res.status(200).json({
    data: { message: 'Generated image deleted successfully', id: image._id },
  });
});
