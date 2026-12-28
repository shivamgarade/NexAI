import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    name: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    passwordHash: {
      type: String,
      select: false,
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    wallet: {
      creditsRemaining: {
        type: Number,
        default: 100,
        min: 0,
      },
      tier: {
        type: String,
        enum: ['free', 'pro_monthly'],
        default: 'free',
      },
      totalTokensConsumed: {
        type: Number,
        default: 0,
      },
    },
    settings: {
      theme: {
        type: String,
        enum: ['dark', 'light', 'system'],
        default: 'dark',
      },
      defaultModel: {
        type: String,
        enum: ['flash', 'pro'],
        default: 'flash',
      },
      webSearchDefaultOn: {
        type: Boolean,
        default: true,
      },
      imageProvider: {
        type: String,
        enum: ['auto', 'cloudflare', 'nvidia', 'gemini'],
        default: 'auto',
      },
      imageAspectRatio: {
        type: String,
        enum: ['1:1', '1:1-fast', '16:9', '9:16', '4:3', '3:4'],
        default: '1:1',
      },
      thinkingLevel: {
        type: String,
        enum: ['off', 'dynamic', 'low', 'medium', 'high'],
        default: 'dynamic',
      },
      smartTokenOptimization: {
        type: Boolean,
        default: true,
      },
      maxContextTurns: {
        type: Number,
        default: 20,
      },
      conversationWidth: {
        type: String,
        enum: ['narrow', 'default', 'wide', 'fill'],
        default: 'wide',
      },
      contrast: {
        type: String,
        enum: ['default', 'strong'],
        default: 'default',
      },
      screenReaderMode: {
        type: Boolean,
        default: false,
      },
      conversationSteps: {
        type: String,
        enum: ['default', 'verbose'],
        default: 'default',
      },
      font: {
        type: String,
        default: 'Google Sans',
      },
      fontSize: {
        type: String,
        default: '14px',
      },
      palette: {
        type: String,
        enum: ['pine', 'brass', 'teal', 'mono'],
        default: 'pine',
      },
      themePresetLight: {
        type: String,
        default: 'Default Light',
      },
      themePresetDark: {
        type: String,
        default: 'Default Dark',
      },
      customColors: {
        type: Map,
        of: String,
        default: {},
      },
      interviewGuardrailLevel: {
        type: String,
        enum: ['strict_socratic', 'guided', 'direct'],
        default: 'strict_socratic',
      },
      toolExecutionMode: {
        type: String,
        enum: ['auto', 'confirm', 'manual'],
        default: 'auto',
      },
      personalization: {
        customInstructions: {
          type: String,
          default: '',
          trim: true,
          maxlength: 2000,
        },
        responseTone: {
          type: String,
          enum: ['default', 'concise', 'detailed', 'technical', 'casual'],
          default: 'default',
        },
        aiMemoryEnabled: {
          type: Boolean,
          default: true,
        },
      },
    },
  },
  { timestamps: true },
);

userSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.passwordHash;
    delete ret.__v;
    return ret;
  },
});

export const User = mongoose.model('User', userSchema);
