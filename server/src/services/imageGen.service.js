import { env } from '../config/env.js';
import { getGeminiClient, getModelName } from '../config/gemini.js';
import { GeneratedImage } from '../models/GeneratedImage.js';
import { LibraryItem } from '../models/LibraryItem.js';
import { UsageLog } from '../models/UsageLog.js';
import { storageService } from './storage.service.js';
import { deductCredits } from './credit.service.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

export const ASPECT_RATIO_PRESETS = {
  '1:1': { width: 1024, height: 1024, label: 'Square (1:1)' },
  '1:1-fast': { width: 512, height: 512, label: 'Fast Square (512px)' },
  '16:9': { width: 1024, height: 576, label: 'Landscape (16:9)' },
  '9:16': { width: 576, height: 1024, label: 'Portrait (9:16)' },
  '4:3': { width: 1024, height: 768, label: 'Standard (4:3)' },
  '3:4': { width: 768, height: 1024, label: 'Vertical (3:4)' },
};

const REQUEST_TIMEOUT_MS = 60000;
const FREE_PROVIDERS = new Set(['cloudflare', 'nvidia']);

/**
 * Returns the UTC start of today (00:00:00.000 UTC) matching Cloudflare's daily reset cycle.
 * @returns {Date}
 */
function getTodayStartUTC() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
}

/**
 * Detects image MIME type and file extension from raw buffer magic bytes.
 * @param {Buffer} buffer
 * @returns {{ mimeType: string, ext: string }}
 */
export function detectImageFormat(buffer) {
  if (buffer && buffer.length >= 12) {
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
      return { mimeType: 'image/png', ext: 'png' };
    }
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return { mimeType: 'image/jpeg', ext: 'jpg' };
    }
    if (
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return { mimeType: 'image/webp', ext: 'webp' };
    }
  }
  return { mimeType: 'image/png', ext: 'png' };
}

/**
 * Estimates Cloudflare Workers AI neuron consumption based on published pricing:
 * - flux-2-klein-4b: 104.20 neurons per MP (1024x1024 = 1.048576 MP)
 * - flux-1-schnell: 4.80 neurons per 512x512 tile + 9.60 neurons per step per tile
 * - flux-2-klein-9b: 1363.64 neurons per first MP
 * @param {{ model: string, width: number, height: number, steps?: number }} params
 * @returns {number}
 */
export function estimateCloudflareNeurons({ model = '', width = 1024, height = 1024, steps = 4 }) {
  const lower = model.toLowerCase();
  const megapixels = Math.max(0.25, (width * height) / (1024 * 1024));

  if (lower.includes('flux-2-klein-4b')) {
    return Math.ceil(megapixels * 104.2);
  }
  if (lower.includes('flux-2-klein-9b')) {
    return Math.ceil(1363.64 + Math.max(0, megapixels - 1) * 181.82);
  }
  if (lower.includes('flux-1-schnell')) {
    const tiles = Math.max(1, Math.ceil(width / 512) * Math.ceil(height / 512));
    return Math.ceil(tiles * 4.8 + tiles * steps * 9.6);
  }
  return Math.ceil(megapixels * 120);
}

/**
 * Returns whether each provider has its required environment credentials configured.
 * @returns {{ cloudflare: boolean, nvidia: boolean, gemini: boolean }}
 */
export function getConfiguredProviders() {
  return {
    cloudflare: Boolean(env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN),
    nvidia: Boolean(env.NVIDIA_API_KEY),
    gemini: Boolean(env.GEMINI_API_KEY && env.GEMINI_IMAGE_MODEL),
  };
}

/**
 * Calculates Cloudflare neuron consumption recorded today (since 00:00 UTC).
 * @returns {Promise<{ used: number, limit: number, remaining: number, countToday: number }>}
 */
export async function getCloudflareDailyUsage() {
  const limit = env.CLOUDFLARE_DAILY_NEURON_LIMIT || 10000;
  const todayStart = getTodayStartUTC();

  try {
    const agg = await GeneratedImage.aggregate([
      { $match: { provider: 'cloudflare', createdAt: { $gte: todayStart } } },
      {
        $group: {
          _id: null,
          totalNeurons: { $sum: '$neuronsEstimated' },
          countToday: { $sum: 1 },
        },
      },
    ]);
    const used = agg[0]?.totalNeurons || 0;
    const countToday = agg[0]?.countToday || 0;
    return {
      used,
      limit,
      remaining: Math.max(0, limit - used),
      countToday,
    };
  } catch (err) {
    logger.warn({ err: err.message }, 'Failed to aggregate Cloudflare daily neuron usage');
    return { used: 0, limit, remaining: limit, countToday: 0 };
  }
}

/**
 * Returns sanitized provider availability and daily free-tier telemetry (no secrets).
 * @returns {Promise<object>}
 */
export async function getImageServiceStatus() {
  const configured = getConfiguredProviders();
  const cloudflareUsage = await getCloudflareDailyUsage();
  const approxPer1024 = estimateCloudflareNeurons({
    model: env.CLOUDFLARE_IMAGE_MODEL,
    width: 1024,
    height: 1024,
  });

  return {
    defaultProvider: env.IMAGE_PROVIDER || 'auto',
    anyFreeConfigured: configured.cloudflare || configured.nvidia,
    anyConfigured: configured.cloudflare || configured.nvidia || configured.gemini,
    providers: [
      {
        id: 'cloudflare',
        label: 'Cloudflare Workers AI',
        model: env.CLOUDFLARE_IMAGE_MODEL,
        tier: 'free',
        configured: configured.cloudflare,
        quota: {
          unit: 'neurons/day',
          used: cloudflareUsage.used,
          limit: cloudflareUsage.limit,
          remaining: cloudflareUsage.remaining,
          countToday: cloudflareUsage.countToday,
          estimatedImagesLeft: approxPer1024 > 0 ? Math.floor(cloudflareUsage.remaining / approxPer1024) : 0,
          resetTimeUTC: '00:00 UTC',
        },
      },
      {
        id: 'nvidia',
        label: 'NVIDIA Build (NIM)',
        model: env.NVIDIA_IMAGE_MODEL,
        tier: 'free',
        configured: configured.nvidia,
        quota: {
          unit: 'dev RPM',
          limit: 40,
          note: 'Free prototyping rate-limit (no daily credit cap)',
        },
      },
      {
        id: 'gemini',
        label: 'Google Gemini Image',
        model: getModelName('image') || null,
        tier: 'paid',
        configured: configured.gemini,
        quota: {
          unit: 'credits',
          note: 'Requires paid Gemini API billing & GEMINI_IMAGE_MODEL env var',
        },
      },
    ],
    aspectRatios: Object.entries(ASPECT_RATIO_PRESETS).map(([id, preset]) => ({
      id,
      ...preset,
    })),
  };
}

/**
 * Resolves ordered list of providers to attempt.
 * 'auto' strictly prefers free-tier engines (cloudflare -> nvidia) and never silently bills Gemini.
 * @param {'auto' | 'cloudflare' | 'nvidia' | 'gemini'} requestedProvider
 * @returns {Array<'cloudflare' | 'nvidia' | 'gemini'>}
 */
export function resolveProviderOrder(requestedProvider = 'auto') {
  const configured = getConfiguredProviders();
  const mode = requestedProvider === 'auto' ? env.IMAGE_PROVIDER || 'auto' : requestedProvider;

  if (mode === 'gemini') {
    if (!configured.gemini) {
      throw new ApiError(
        400,
        'GEMINI_IMAGE_NOT_CONFIGURED',
        'Gemini image generation requires both GEMINI_API_KEY and GEMINI_IMAGE_MODEL in server/.env (paid billing tier required).',
      );
    }
    return ['gemini'];
  }

  if (mode === 'cloudflare') {
    if (!configured.cloudflare) {
      throw new ApiError(
        400,
        'CLOUDFLARE_NOT_CONFIGURED',
        'Cloudflare Workers AI is not configured. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN to server/.env.',
      );
    }
    return configured.nvidia ? ['cloudflare', 'nvidia'] : ['cloudflare'];
  }

  if (mode === 'nvidia') {
    if (!configured.nvidia) {
      throw new ApiError(
        400,
        'NVIDIA_NOT_CONFIGURED',
        'NVIDIA Build (NIM) is not configured. Add NVIDIA_API_KEY to server/.env.',
      );
    }
    return configured.cloudflare ? ['nvidia', 'cloudflare'] : ['nvidia'];
  }

  // auto mode: free providers only (never auto-bill Gemini)
  const order = [];
  if (configured.cloudflare) order.push('cloudflare');
  if (configured.nvidia) order.push('nvidia');

  if (order.length === 0) {
    throw new ApiError(
      503,
      'IMAGE_PROVIDER_NOT_CONFIGURED',
      'No free-tier image generation provider is configured. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (recommended, ~95 free 1024x1024 images/day) or NVIDIA_API_KEY to server/.env.',
    );
  }

  return order;
}

/**
 * Generates an image via Cloudflare Workers AI REST API.
 * Uses multipart/form-data for FLUX.2 models and JSON for FLUX.1 Schnell.
 */
async function generateWithCloudflare({ prompt, width, height, steps = 4, seed }) {
  const model = env.CLOUDFLARE_IMAGE_MODEL;
  const url = `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`;
  const isMultipartModel = model.toLowerCase().includes('flux-2');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    let response;
    if (isMultipartModel) {
      const form = new FormData();
      form.append('prompt', prompt);
      form.append('width', String(width));
      form.append('height', String(height));
      if (Number.isInteger(seed)) {
        form.append('seed', String(seed));
      }
      response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
        },
        body: form,
        signal: controller.signal,
      });
    } else {
      const body = {
        prompt,
        steps: Math.min(Math.max(1, steps), 8),
        ...(Number.isInteger(seed) ? { seed } : {}),
      };
      response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Cloudflare AI error (${response.status}): ${errText.slice(0, 240)}`);
    }

    const json = await response.json();
    const base64 = json?.result?.image;
    if (!json?.success || !base64) {
      const detail = json?.errors?.[0]?.message || 'Empty image returned by Cloudflare Workers AI';
      throw new Error(detail);
    }

    const buffer = Buffer.from(base64, 'base64');
    const { mimeType, ext } = detectImageFormat(buffer);
    const neuronsEstimated = estimateCloudflareNeurons({ model, width, height, steps });

    return {
      buffer,
      mimeType,
      ext,
      provider: 'cloudflare',
      model,
      seed: Number.isInteger(seed) ? seed : null,
      tokensUsed: 0,
      neuronsEstimated,
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Generates an image via NVIDIA Build (NIM) Visual Generative AI REST API.
 */
async function generateWithNvidia({ prompt, width, height, steps = 4, seed }) {
  const model = env.NVIDIA_IMAGE_MODEL;
  const url = `https://ai.api.nvidia.com/v1/genai/${model}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const isKleinModel = model.includes('flux.2-klein') || model.includes('flux-3-image-klein');
    const payload = {
      prompt,
      width,
      height,
      steps: Math.min(Math.max(1, steps), model.includes('schnell') || isKleinModel ? 4 : 30),
      // flux.2-klein / flux-3-image-klein reject extra fields like `seed` with HTTP 422
      ...(!isKleinModel ? { seed: Number.isInteger(seed) ? seed : 0 } : {}),
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.NVIDIA_API_KEY}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`NVIDIA NIM error (${response.status}): ${errText.slice(0, 240)}`);
    }

    const json = await response.json();
    const artifact = json?.artifacts?.[0];
    if (!artifact?.base64) {
      throw new Error('Empty image artifact returned by NVIDIA NIM');
    }

    const finishReason = artifact.finishReason || artifact.finish_reason;
    if (finishReason === 'CONTENT_FILTERED') {
      throw new Error('NVIDIA NIM returned CONTENT_FILTERED placeholder image');
    }

    const buffer = Buffer.from(artifact.base64, 'base64');
    const { mimeType, ext } = detectImageFormat(buffer);

    return {
      buffer,
      mimeType,
      ext,
      provider: 'nvidia',
      model,
      seed: typeof artifact.seed === 'number' ? artifact.seed : Number.isInteger(seed) ? seed : null,
      tokensUsed: 0,
      neuronsEstimated: 0,
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Generates an image via opt-in paid Gemini image model using @google/genai.
 */
async function generateWithGemini({ prompt }) {
  const model = getModelName('image');
  if (!model) {
    throw new Error('GEMINI_IMAGE_MODEL is not configured in server/.env');
  }

  const client = getGeminiClient();
  const response = await client.models.generateContent({
    model,
    contents: prompt,
    config: {
      responseModalities: ['TEXT', 'IMAGE'],
    },
  });

  const parts = response?.candidates?.[0]?.content?.parts || [];
  const imagePart = parts.find((part) => part.inlineData?.data);
  if (!imagePart) {
    throw new Error('Gemini did not return image data for this prompt');
  }

  const buffer = Buffer.from(imagePart.inlineData.data, 'base64');
  const detected = detectImageFormat(buffer);
  const mimeType = imagePart.inlineData.mimeType || detected.mimeType;
  const ext = mimeType.includes('jpeg') ? 'jpg' : mimeType.includes('webp') ? 'webp' : 'png';

  const usage = response.usageMetadata || {};
  const tokensUsed =
    usage.totalTokenCount ?? (usage.promptTokenCount || 0) + (usage.candidatesTokenCount || 0);

  return {
    buffer,
    mimeType,
    ext,
    provider: 'gemini',
    model,
    seed: null,
    tokensUsed: Math.max(0, tokensUsed),
    neuronsEstimated: 0,
  };
}

/**
 * Generates an image with provider failover, uploads via storageService (without silently
 * creating a LibraryItem so Suggest -> Review -> Confirm is respected), logs usage,
 * and persists metadata in GeneratedImage.
 */
export async function generateAndStoreImage({
  userId,
  prompt,
  aspectRatio = '1:1',
  provider = 'auto',
  steps,
  seed,
  chatId = null,
}) {
  const preset = ASPECT_RATIO_PRESETS[aspectRatio] || ASPECT_RATIO_PRESETS['1:1'];
  const { width, height } = preset;
  const providerOrder = resolveProviderOrder(provider);

  // Soft-skip Cloudflare when local daily neuron estimate is already exhausted and fallback exists
  const filteredOrder = [...providerOrder];
  let cfSoftSkipped = false;
  if (filteredOrder[0] === 'cloudflare' && filteredOrder.includes('nvidia')) {
    const cfUsage = await getCloudflareDailyUsage();
    const needed = estimateCloudflareNeurons({
      model: env.CLOUDFLARE_IMAGE_MODEL,
      width,
      height,
      steps: steps || 4,
    });
    if (cfUsage.remaining < needed) {
      filteredOrder.shift();
      filteredOrder.push('cloudflare'); // still keep as last resort in case CF count differs
      cfSoftSkipped = true;
    }
  }

  let result = null;
  let fallbackFrom = null;
  const errors = [];

  for (let i = 0; i < filteredOrder.length; i++) {
    const currentProvider = filteredOrder[i];
    try {
      if (currentProvider === 'cloudflare') {
        result = await generateWithCloudflare({ prompt, width, height, steps: steps || 4, seed });
      } else if (currentProvider === 'nvidia') {
        result = await generateWithNvidia({ prompt, width, height, steps: steps || 4, seed });
      } else if (currentProvider === 'gemini') {
        result = await generateWithGemini({ prompt });
      }

      if (i > 0) {
        fallbackFrom = filteredOrder[0];
      } else if (cfSoftSkipped && currentProvider !== 'cloudflare') {
        fallbackFrom = 'cloudflare';
      }
      break;
    } catch (err) {
      errors.push(`${currentProvider}: ${err.message}`);
      logger.warn(
        { provider: currentProvider, error: err.message },
        'Image generation provider failed; trying next configured fallback',
      );
    }
  }

  if (!result) {
    throw new ApiError(
      502,
      'IMAGE_GENERATION_FAILED',
      `Image generation failed across all available providers (${errors.join(' | ')})`,
    );
  }

  // Persist binary asset via storageService (no userId so Library save stays explicit)
  const slug = prompt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 36) || 'image';
  const fileName = `nexai_${slug}_${Date.now()}.${result.ext}`;

  const uploaded = await storageService.upload({
    file: result.buffer,
    fileName,
    mimeType: result.mimeType,
    source: 'generated-image',
    folder: '/nexai/generated',
  });

  // Account usage: paid Gemini deducts real credits; free tiers log 0-credit activity
  let creditsDeducted = 0;
  let creditsRemaining = null;
  if (!FREE_PROVIDERS.has(result.provider) && result.tokensUsed > 0 && userId) {
    try {
      const deduction = await deductCredits({
        userId,
        tokensUsed: result.tokensUsed,
        feature: 'image',
        model: 'image',
      });
      creditsDeducted = deduction.creditsDeducted;
      creditsRemaining = deduction.creditsRemaining;
    } catch (err) {
      logger.warn({ err: err.message }, 'Failed to deduct credits for Gemini image generation');
    }
  } else if (userId) {
    try {
      await UsageLog.create({
        userId,
        model: 'image',
        feature: 'image',
        tokensUsed: 0,
        creditsDeducted: 0,
      });
    } catch (err) {
      logger.warn({ err: err.message }, 'Failed to write free-tier image UsageLog entry');
    }
  }

  const record = await GeneratedImage.create({
    userId,
    prompt,
    provider: result.provider,
    model: result.model,
    aspectRatio,
    width,
    height,
    seed: result.seed,
    url: uploaded.url,
    thumbnailUrl: uploaded.thumbnailUrl || uploaded.url,
    mimeType: result.mimeType,
    size: uploaded.size || result.buffer.length,
    storageProvider: uploaded.provider || 'local',
    storageFileId: uploaded.fileId || '',
    fallbackFrom,
    chatId: chatId || null,
    tokensUsed: result.tokensUsed,
    creditsDeducted,
    neuronsEstimated: result.neuronsEstimated,
  });

  // Automatically catalog every generated image into the user's Library Images tab
  if (userId) {
    try {
      const safeTitle = prompt.slice(0, 80).trim() || 'Generated Image';
      const libraryItem = await LibraryItem.create({
        userId,
        type: 'image',
        title: safeTitle,
        summary: `Generated with ${result.provider} (${result.model}) at ${width}×${height}.`,
        content: prompt,
        url: uploaded.url,
        category: 'other',
        fileFormat: result.ext,
        fileName,
        mimeType: result.mimeType,
        size: uploaded.size || result.buffer.length,
        tags: Array.from(new Set(['ai-generated', 'image', result.provider])),
        imageMeta: {
          provider: result.provider,
          model: result.model,
          width,
          height,
          aspectRatio,
          seed: result.seed,
          generatedImageId: record._id,
        },
      });
      record.libraryItemId = libraryItem._id;
      await record.save();
    } catch (libErr) {
      logger.warn({ err: libErr.message }, 'Failed to auto-save generated image to Library');
    }
  }

  return {
    image: record,
    creditsDeducted,
    creditsRemaining,
  };
}

export const imageGenService = {
  getStatus: getImageServiceStatus,
  getConfiguredProviders,
  resolveProviderOrder,
  generateAndStore: generateAndStoreImage,
  estimateCloudflareNeurons,
  detectImageFormat,
};
