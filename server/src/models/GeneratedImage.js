import mongoose from 'mongoose';

const generatedImageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    prompt: {
      type: String,
      required: true,
      trim: true,
    },
    provider: {
      type: String,
      enum: ['cloudflare', 'nvidia', 'gemini'],
      required: true,
    },
    model: {
      type: String,
      required: true,
      trim: true,
    },
    aspectRatio: {
      type: String,
      enum: ['1:1', '1:1-fast', '16:9', '9:16', '4:3', '3:4'],
      default: '1:1',
    },
    width: {
      type: Number,
      default: 1024,
    },
    height: {
      type: Number,
      default: 1024,
    },
    seed: {
      type: Number,
      default: null,
    },
    url: {
      type: String,
      required: true,
    },
    thumbnailUrl: {
      type: String,
      default: '',
    },
    mimeType: {
      type: String,
      default: 'image/png',
    },
    size: {
      type: Number,
      default: 0,
    },
    storageProvider: {
      type: String,
      enum: ['imagekit', 'cloudinary', 'local'],
      default: 'local',
    },
    storageFileId: {
      type: String,
      default: '',
    },
    fallbackFrom: {
      type: String,
      default: null,
    },
    libraryItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LibraryItem',
      default: null,
    },
    chatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chat',
      default: null,
    },
    tokensUsed: {
      type: Number,
      default: 0,
    },
    creditsDeducted: {
      type: Number,
      default: 0,
    },
    neuronsEstimated: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true },
);

generatedImageSchema.index({ userId: 1, createdAt: -1 });
generatedImageSchema.index({ provider: 1, createdAt: -1 });

export const GeneratedImage = mongoose.model('GeneratedImage', generatedImageSchema);
