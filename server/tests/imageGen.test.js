import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { GeneratedImage } from '../src/models/GeneratedImage.js';
import { LibraryItem } from '../src/models/LibraryItem.js';
import { UsageLog } from '../src/models/UsageLog.js';
import { generateAccessToken } from '../src/utils/token.js';
import {
  detectImageFormat,
  estimateCloudflareNeurons,
  resolveProviderOrder,
} from '../src/services/imageGen.service.js';
import { storageService } from '../src/services/storage.service.js';
import { executeAgentTool } from '../src/services/tools.service.js';

// Minimal valid 1x1 PNG buffer
const TINY_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);
const TINY_PNG_B64 = TINY_PNG_BUFFER.toString('base64');

describe('Image Generation Feature', () => {
  let userA = null;
  let userB = null;
  let tokenA = '';
  let originalEnv = {};

  beforeAll(async () => {
    await connectDB();
    originalEnv = {
      IMAGE_PROVIDER: env.IMAGE_PROVIDER,
      CLOUDFLARE_ACCOUNT_ID: env.CLOUDFLARE_ACCOUNT_ID,
      CLOUDFLARE_API_TOKEN: env.CLOUDFLARE_API_TOKEN,
      CLOUDFLARE_IMAGE_MODEL: env.CLOUDFLARE_IMAGE_MODEL,
      NVIDIA_API_KEY: env.NVIDIA_API_KEY,
      NVIDIA_IMAGE_MODEL: env.NVIDIA_IMAGE_MODEL,
      GEMINI_IMAGE_MODEL: env.GEMINI_IMAGE_MODEL,
    };
  });

  const cleanupUsers = async (ids) => {
    if (!ids.length) return;
    await GeneratedImage.deleteMany({ userId: { $in: ids } });
    await LibraryItem.deleteMany({ userId: { $in: ids } });
    await UsageLog.deleteMany({ userId: { $in: ids } });
    await User.deleteMany({ _id: { $in: ids } });
  };

  afterAll(async () => {
    Object.assign(env, originalEnv);
    const users = await User.find({ email: /@imagetest\.nexai\.test$/ }).select('_id');
    await cleanupUsers(users.map((u) => u._id));
    await disconnectDB();
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    Object.assign(env, originalEnv);
    env.IMAGE_PROVIDER = 'auto';
    env.CLOUDFLARE_ACCOUNT_ID = '';
    env.CLOUDFLARE_API_TOKEN = '';
    env.CLOUDFLARE_IMAGE_MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
    env.NVIDIA_API_KEY = '';
    env.NVIDIA_IMAGE_MODEL = 'black-forest-labs/flux.2-klein-4b';
    env.GEMINI_IMAGE_MODEL = '';

    if (userA || userB) {
      await cleanupUsers([userA?._id, userB?._id].filter(Boolean));
    }

    userA = await User.create({
      email: `img_a_${Date.now()}_${Math.random()}@imagetest.nexai.test`,
      wallet: { creditsRemaining: 0, tier: 'free', totalTokensConsumed: 0 },
    });
    userB = await User.create({
      email: `img_b_${Date.now()}_${Math.random()}@imagetest.nexai.test`,
      wallet: { creditsRemaining: 50, tier: 'free', totalTokensConsumed: 0 },
    });
    tokenA = generateAccessToken(userA);
  });

  describe('Pure helpers', () => {
    it('detects PNG, JPEG, and WEBP magic bytes', () => {
      expect(detectImageFormat(TINY_PNG_BUFFER)).toEqual({ mimeType: 'image/png', ext: 'png' });
      expect(detectImageFormat(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toEqual({
        mimeType: 'image/jpeg',
        ext: 'jpg',
      });
      const webp = Buffer.from('RIFFxxxxWEBP');
      expect(detectImageFormat(webp)).toEqual({ mimeType: 'image/webp', ext: 'webp' });
    });

    it('estimates Cloudflare neuron costs for FLUX.2 Klein 4B and FLUX.1 Schnell', () => {
      expect(
        estimateCloudflareNeurons({
          model: '@cf/black-forest-labs/flux-2-klein-4b',
          width: 1024,
          height: 1024,
        }),
      ).toBe(105);

      expect(
        estimateCloudflareNeurons({
          model: '@cf/black-forest-labs/flux-1-schnell',
          width: 512,
          height: 512,
          steps: 4,
        }),
      ).toBe(44);
    });

    it('orders free providers only in auto mode (never silently selects paid Gemini)', () => {
      env.CLOUDFLARE_ACCOUNT_ID = 'cf-acc';
      env.CLOUDFLARE_API_TOKEN = 'cf-tok';
      env.NVIDIA_API_KEY = 'nv-key';
      env.GEMINI_IMAGE_MODEL = 'gemini-2.5-flash-image';

      expect(resolveProviderOrder('auto')).toEqual(['cloudflare', 'nvidia']);
      expect(resolveProviderOrder('nvidia')).toEqual(['nvidia', 'cloudflare']);
      expect(resolveProviderOrder('gemini')).toEqual(['gemini']);
    });

    it('throws 503 when no free-tier provider is configured in auto mode', () => {
      env.GEMINI_IMAGE_MODEL = 'gemini-2.5-flash-image';
      expect(() => resolveProviderOrder('auto')).toThrow(/No free-tier image generation provider/);
    });
  });

  describe('API Endpoints', () => {
    it('returns 401 when unauthenticated', async () => {
      const res = await request(app).get('/api/images/status');
      expect(res.status).toBe(401);
    });

    it('returns provider availability and quota telemetry on GET /api/images/status', async () => {
      env.CLOUDFLARE_ACCOUNT_ID = 'cf-acc';
      env.CLOUDFLARE_API_TOKEN = 'cf-tok';

      const res = await request(app)
        .get('/api/images/status')
        .set('Authorization', `Bearer ${tokenA}`);

      expect(res.status).toBe(200);
      expect(res.body.data.anyFreeConfigured).toBe(true);
      const cf = res.body.data.providers.find((p) => p.id === 'cloudflare');
      expect(cf.configured).toBe(true);
      expect(cf.quota.limit).toBe(10000);
      expect(JSON.stringify(res.body)).not.toContain('cf-tok');
    });

    it('validates prompt length on POST /api/images/generate', async () => {
      const res = await request(app)
        .post('/api/images/generate')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ prompt: 'hi' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('enforces HTTP 402 credit check strictly for paid Gemini engine', async () => {
      env.GEMINI_IMAGE_MODEL = 'gemini-2.5-flash-image';

      const res = await request(app)
        .post('/api/images/generate')
        .set('Authorization', `Bearer ${tokenA}`) // userA has 0 credits
        .send({ prompt: 'A minimalist cobalt mountain landscape', provider: 'gemini' });

      expect(res.status).toBe(402);
      expect(res.body.error.code).toBe('INSUFFICIENT_CREDITS');
    });

    it('generates with Cloudflare FLUX.2 Klein (multipart) even at 0 credits and auto-saves to Library Images tab', async () => {
      env.CLOUDFLARE_ACCOUNT_ID = 'cf-acc';
      env.CLOUDFLARE_API_TOKEN = 'cf-tok';

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, result: { image: TINY_PNG_B64 }, errors: [] }),
      });
      vi.spyOn(storageService, 'upload').mockResolvedValueOnce({
        url: '/uploads/mock_cf.png',
        thumbnailUrl: '/uploads/mock_cf.png',
        fileId: 'mock_cf.png',
        size: TINY_PNG_BUFFER.length,
        provider: 'local',
      });

      const res = await request(app)
        .post('/api/images/generate')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ prompt: 'Futuristic library interior at dawn', aspectRatio: '16:9' });

      expect(res.status).toBe(201);
      expect(res.body.data.image.provider).toBe('cloudflare');
      expect(res.body.data.image.width).toBe(1024);
      expect(res.body.data.image.height).toBe(576);
      expect(res.body.data.image.url).toBe('/uploads/mock_cf.png');
      expect(res.body.data.image.libraryItemId).toBeTruthy();
      expect(res.body.data.creditsDeducted).toBe(0);

      // Verify FormData multipart body was used for flux-2-klein
      const [calledUrl, calledInit] = globalThis.fetch.mock.calls[0];
      expect(calledUrl).toContain('flux-2-klein-4b');
      expect(calledInit.body).toBeInstanceOf(FormData);

      // Confirm LibraryItem (type: 'image') was auto-saved and appears under GET /api/library?tab=images
      const libRes = await request(app)
        .get('/api/library?tab=images')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(libRes.status).toBe(200);
      expect(libRes.body.data).toHaveLength(1);
      expect(libRes.body.data[0].type).toBe('image');
      expect(libRes.body.data[0].imageMeta.aspectRatio).toBe('16:9');
      expect(libRes.body.meta.counts.images).toBe(1);

      // Confirm 0-credit UsageLog entry was written
      const log = await UsageLog.findOne({ userId: userA._id, feature: 'image' });
      expect(log).toBeTruthy();
      expect(log.creditsDeducted).toBe(0);
    });

    it('persists imageProvider and imageAspectRatio via PATCH /api/users/me/settings', async () => {
      const res = await request(app)
        .patch('/api/users/me/settings')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ imageProvider: 'cloudflare', imageAspectRatio: '16:9' });

      expect(res.status).toBe(200);
      expect(res.body.data.user.settings.imageProvider).toBe('cloudflare');
      expect(res.body.data.user.settings.imageAspectRatio).toBe('16:9');
    });

    it('honors explicit chat aspectRatio even if the model guesses 1:1', async () => {
      env.CLOUDFLARE_ACCOUNT_ID = 'cf-acc';
      env.CLOUDFLARE_API_TOKEN = 'cf-tok';

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, result: { image: TINY_PNG_B64 }, errors: [] }),
      });
      vi.spyOn(storageService, 'upload').mockResolvedValueOnce({
        url: '/uploads/mock_ratio.png',
        thumbnailUrl: '/uploads/mock_ratio.png',
        fileId: 'mock_ratio.png',
        size: TINY_PNG_BUFFER.length,
        provider: 'local',
      });

      const toolResult = await executeAgentTool(
        'generate_image',
        { prompt: 'Alpine lake at sunrise', aspectRatio: '1:1' },
        {
          userId: userA._id,
          imageAspectRatio: '16:9',
          explicitImageRatio: true,
        },
      );

      expect(toolResult.success).toBe(true);
      expect(toolResult.image.aspectRatio).toBe('16:9');
      expect(toolResult.image.width).toBe(1024);
      expect(toolResult.image.height).toBe(576);
    });

    it('falls back automatically to NVIDIA NIM when Cloudflare fails', async () => {
      env.CLOUDFLARE_ACCOUNT_ID = 'cf-acc';
      env.CLOUDFLARE_API_TOKEN = 'cf-tok';
      env.NVIDIA_API_KEY = 'nv-key';

      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce({
          ok: false,
          status: 429,
          text: async () => 'Daily neuron limit reached',
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            artifacts: [{ base64: TINY_PNG_B64, seed: 42, finish_reason: 'SUCCESS' }],
          }),
        });
      vi.spyOn(storageService, 'upload').mockResolvedValueOnce({
        url: '/uploads/mock_nv.png',
        thumbnailUrl: '/uploads/mock_nv.png',
        fileId: 'mock_nv.png',
        size: TINY_PNG_BUFFER.length,
        provider: 'local',
      });

      const res = await request(app)
        .post('/api/images/generate')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ prompt: 'Clean isometric server rack diagram' });

      expect(res.status).toBe(201);
      expect(res.body.data.image.provider).toBe('nvidia');
      expect(res.body.data.image.fallbackFrom).toBe('cloudflare');
      expect(res.body.data.image.seed).toBe(42);
    });

    it('rejects NVIDIA CONTENT_FILTERED placeholder and falls back to Cloudflare', async () => {
      env.CLOUDFLARE_ACCOUNT_ID = 'cf-acc';
      env.CLOUDFLARE_API_TOKEN = 'cf-tok';
      env.NVIDIA_API_KEY = 'nv-key';

      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            artifacts: [{ base64: TINY_PNG_B64, finishReason: 'CONTENT_FILTERED' }],
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true, result: { image: TINY_PNG_B64 }, errors: [] }),
        });
      vi.spyOn(storageService, 'upload').mockResolvedValueOnce({
        url: '/uploads/mock_cf_fallback.png',
        thumbnailUrl: '/uploads/mock_cf_fallback.png',
        fileId: 'mock_cf_fallback.png',
        size: TINY_PNG_BUFFER.length,
        provider: 'local',
      });

      const res = await request(app)
        .post('/api/images/generate')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ prompt: 'A sunlit library interior', provider: 'nvidia' });

      expect(res.status).toBe(201);
      expect(res.body.data.image.provider).toBe('cloudflare');
      expect(res.body.data.image.fallbackFrom).toBe('nvidia');

      // Verify `seed` was omitted for flux.2-klein
      const sentBody = JSON.parse(globalThis.fetch.mock.calls[0][1].body);
      expect(sentBody).not.toHaveProperty('seed');
    });

    it('explicitly saves image to Library once and isolates images across users', async () => {
      const imgA = await GeneratedImage.create({
        userId: userA._id,
        prompt: 'User A neon skyline',
        provider: 'cloudflare',
        model: '@cf/black-forest-labs/flux-2-klein-4b',
        width: 1024,
        height: 1024,
        url: '/uploads/a.png',
        mimeType: 'image/png',
        size: 123,
      });
      const imgB = await GeneratedImage.create({
        userId: userB._id,
        prompt: 'User B private image',
        provider: 'nvidia',
        model: 'black-forest-labs/flux-1-schnell',
        width: 1024,
        height: 1024,
        url: '/uploads/b.png',
        mimeType: 'image/png',
        size: 456,
      });

      // Cross-user isolation
      const listRes = await request(app)
        .get('/api/images')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.data).toHaveLength(1);
      expect(listRes.body.data[0]._id).toBe(imgA._id.toString());

      const forbiddenSave = await request(app)
        .post(`/api/images/${imgB._id}/save-to-library`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({});
      expect(forbiddenSave.status).toBe(404);

      const forbiddenDelete = await request(app)
        .delete(`/api/images/${imgB._id}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(forbiddenDelete.status).toBe(404);

      // Save to Library (first call creates item, second call is idempotent)
      const save1 = await request(app)
        .post(`/api/images/${imgA._id}/save-to-library`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Neon Skyline Poster', tags: ['poster'] });
      expect(save1.status).toBe(201);
      expect(save1.body.data.alreadySaved).toBe(false);
      expect(save1.body.data.libraryItem.type).toBe('image');

      const save2 = await request(app)
        .post(`/api/images/${imgA._id}/save-to-library`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({});
      expect(save2.status).toBe(200);
      expect(save2.body.data.alreadySaved).toBe(true);

      // Delete removes GeneratedImage while preserving saved LibraryItem
      const delRes = await request(app)
        .delete(`/api/images/${imgA._id}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(delRes.status).toBe(200);

      const preservedLib = await LibraryItem.findById(save1.body.data.libraryItem._id);
      expect(preservedLib).toBeTruthy();
    });
  });
});
