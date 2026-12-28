import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  // Required in Step 1
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(5000),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  MONGODB_URI_TEST: z.string().optional(),

  // Required in Step 2: Auth
  JWT_ACCESS_SECRET: z.string().min(1, 'JWT_ACCESS_SECRET is required'),
  JWT_REFRESH_SECRET: z.string().min(1, 'JWT_REFRESH_SECRET is required'),
  GOOGLE_CLIENT_ID: z.string().optional(),
  // Step 3: AI & Credits
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_FLASH_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_PRO_MODEL: z.string().default('gemini-3.1-pro-preview'),
  GEMINI_INTERVIEW_GRADER_MODEL: z.string().optional(),
  GEMINI_EMBED_MODEL: z.string().default('gemini-embedding-001'),
  GEMINI_TTS_MODEL: z.string().default('gemini-3.8-flash-lite-tts'),
  GEMINI_IMAGE_MODEL: z.string().optional(),
  CREDITS_PER_100_TOKENS: z.coerce.number().default(1),
  CREDIT_ENFORCEMENT_MODE: z
    .enum(['quota_free', 'credit_strict'])
    .default(process.env.NODE_ENV === 'test' ? 'credit_strict' : 'quota_free'),

  // Image Generation (Cloudflare Workers AI primary free tier + NVIDIA NIM optional fallback + Gemini opt-in)
  IMAGE_PROVIDER: z.enum(['auto', 'cloudflare', 'nvidia', 'gemini']).default('auto'),
  CLOUDFLARE_ACCOUNT_ID: z.string().optional(),
  CLOUDFLARE_API_TOKEN: z.string().optional(),
  CLOUDFLARE_IMAGE_MODEL: z.string().default('@cf/black-forest-labs/flux-2-klein-4b'),
  CLOUDFLARE_DAILY_NEURON_LIMIT: z.coerce.number().default(10000),
  NVIDIA_API_KEY: z.string().optional(),
  NVIDIA_IMAGE_MODEL: z.string().default('black-forest-labs/flux.2-klein-4b'),

  // Subsequent steps
  PINECONE_API_KEY: z.string().optional(),
  PINECONE_INDEX: z.string().optional(),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  STARTER_CREDITS: z.coerce.number().default(100),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().optional(),

  // Cloud Storage (ImageKit / Cloudinary)
  IMAGEKIT_PUBLIC_KEY: z.string().optional(),
  IMAGEKIT_PRIVATE_KEY: z.string().optional(),
  IMAGEKIT_URL_ENDPOINT: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  CLOUDINARY_UPLOAD_PRESET: z.string().optional(),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error('❌ Environment validation failed:');
  console.error(parsedEnv.error.format());
  process.exit(1);
}

export const env = parsedEnv.data;
