import { z } from 'zod';

export const generateImageSchema = z.object({
  prompt: z
    .string({ required_error: 'Prompt is required' })
    .trim()
    .min(3, 'Prompt must be at least 3 characters')
    .max(1000, 'Prompt must not exceed 1000 characters'),
  aspectRatio: z
    .enum(['1:1', '1:1-fast', '16:9', '9:16', '4:3', '3:4'])
    .default('1:1'),
  provider: z
    .enum(['auto', 'cloudflare', 'nvidia', 'gemini'])
    .default('auto'),
  steps: z.coerce.number().int().min(1).max(30).optional(),
  seed: z.coerce.number().int().min(0).max(2147483647).nullable().optional(),
  chatId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid chat ID format')
    .nullable()
    .optional(),
});

export const listImagesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(24),
  provider: z.enum(['cloudflare', 'nvidia', 'gemini']).optional(),
});

export const imageIdParamSchema = z.object({
  id: z
    .string({ required_error: 'Image ID is required' })
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid image ID format'),
});

export const saveImageToLibrarySchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
});
