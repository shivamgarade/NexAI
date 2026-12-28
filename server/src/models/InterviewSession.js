import mongoose from 'mongoose';

const interviewMessageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ['assistant', 'user'],
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
    },
    requiresCode: {
      type: Boolean,
      default: undefined,
    },
    suggestedLanguage: {
      type: String,
      default: null,
      trim: true,
    },
    starterCode: {
      type: String,
      default: null,
    },
    tokensUsed: {
      type: Number,
      default: 0,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false },
);

const buddyMessageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
    },
    hintLevel: {
      type: String,
      default: 'general',
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false },
);

const keypointSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
    tier: { type: String, enum: ['must', 'should', 'bonus'], required: true },
    weight: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const testCaseSchema = new mongoose.Schema(
  {
    name: { type: String, default: 'Test case' },
    args: { type: [mongoose.Schema.Types.Mixed], default: [] },
    expected: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: false },
);

const blueprintQuestionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    phase: { type: String, required: true },
    competency: { type: String, required: true },
    difficulty: { type: Number, enum: [1, 2, 3], required: true },
    scored: { type: Boolean, default: true },
    spoken: { type: String, required: true },
    screen: { type: String, default: '' },
    keypoints: { type: [keypointSchema], default: [] },
    probes: { type: mongoose.Schema.Types.Mixed, default: {} },
    stretch: { type: String, default: '' },
    redFlags: { type: [String], default: [] },
    modelAnswer: { type: String, default: '' },
    hints: { type: [String], default: [] },
    hintReveals: { type: [[String]], default: [] },
    code: {
      type: new mongoose.Schema(
        {
          language: { type: String, default: 'javascript' },
          starterCode: { type: String, default: '' },
          entry: { type: String, default: '' },
          visibleTests: { type: [testCaseSchema], default: [] },
          hiddenTests: { type: [testCaseSchema], default: [] },
          expectedComplexity: { type: String, default: '' },
        },
        { _id: false },
      ),
      default: undefined,
    },
    source: {
      type: new mongoose.Schema(
        {
          type: { type: String, enum: ['bank', 'llm', 'project', 'resume', 'weakness'] },
          ref: { type: String, default: '' },
          lines: { type: String, default: '' },
        },
        { _id: false },
      ),
      default: undefined,
    },
  },
  { _id: false },
);

const blueprintSchema = new mongoose.Schema(
  {
    rubricProfileId: { type: String, default: 'role_qa_mid' },
    targetDifficulty: { type: Number, enum: [1, 2, 3], default: 2 },
    questions: { type: [blueprintQuestionSchema], default: [] },
  },
  { _id: false },
);

const stateSchema = new mongoose.Schema(
  {
    phase: { type: String, default: 'warmup' },
    qIndex: { type: Number, default: 0 },
    probes: { type: Number, default: 0 },
    nudged: { type: Boolean, default: false },
    stretchUsed: { type: Boolean, default: false },
    turnsOnQuestion: { type: Number, default: 0 },
    clarifyCount: { type: Number, default: 0 },
    offTopicCount: { type: Number, default: 0 },
    difficulty: { type: Number, enum: [1, 2, 3], default: 2 },
    maxDifficultyReached: { type: Number, enum: [1, 2, 3], default: 2 },
    strongStreak: { type: Number, default: 0 },
    weakStreak: { type: Number, default: 0 },
    lastCoverage: { type: Number, default: 0 },
    endsAt: { type: Date, default: null },
    lastAck: { type: String, default: '' },
  },
  { _id: false },
);

const turnSchema = new mongoose.Schema(
  {
    turnId: { type: String, required: true },
    qId: { type: String, required: true },
    who: { type: String, enum: ['user', 'assistant'], required: true },
    kind: {
      type: String,
      enum: ['answer', 'question', 'probe', 'nudge', 'stretch', 'clarify', 'skip', 'repeat', 'ack', 'wrap'],
      default: 'answer',
    },
    text: { type: String, default: '' },
    code: { type: String, default: '' },
    language: { type: String, default: '' },
    inputMode: { type: String, enum: ['text', 'voice'], default: 'text' },
    runResult: { type: mongoose.Schema.Types.Mixed, default: null },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false },
);

const ledgerEntrySchema = new mongoose.Schema(
  {
    qId: { type: String, required: true },
    outcome: {
      type: String,
      enum: ['pending', 'answered', 'skipped', 'not_reached'],
      default: 'pending',
    },
    marks: { type: mongoose.Schema.Types.Mixed, default: {} },
    firstAttemptMarks: { type: mongoose.Schema.Types.Mixed, default: null },
    retried: { type: Boolean, default: false },
    hintLevels: { type: [Number], default: [] },
    nudged: { type: Boolean, default: false },
    probesUsed: { type: Number, default: 0 },
    revealedKeypoints: { type: [String], default: [] },
    promptInjectionFlag: { type: Boolean, default: false },
    clarifications: { type: Number, default: 0 },
    runResult: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: false },
);

const consentFlagsSchema = new mongoose.Schema(
  {
    useResume: { type: Boolean, default: false },
    useProjectFiles: { type: Boolean, default: false },
    usePastWeaknesses: { type: Boolean, default: false },
  },
  { _id: false },
);

const interviewSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    engineVersion: {
      type: Number,
      enum: [1, 2],
      default: 1,
    },
    interviewType: {
      type: String,
      enum: ['role_qa', 'capstone_viva', 'coding_dsa', 'system_design', 'behavioral'],
      default: 'role_qa',
    },
    mode: {
      type: String,
      enum: ['strict', 'coach'],
      default: 'strict',
    },
    role: {
      type: String,
      required: true,
      trim: true,
    },
    difficulty: {
      type: String,
      enum: ['junior', 'mid', 'senior'],
      required: true,
    },
    topic: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['in_progress', 'completed', 'incomplete', 'planning', 'live', 'grading', 'graded'],
      default: 'in_progress',
      index: true,
    },
    version: {
      type: Number,
      default: 0,
    },
    rubricVersion: {
      type: String,
      default: 'v2.0',
    },
    promptVersion: {
      type: String,
      default: 'v2.0',
    },
    graderModel: {
      type: String,
      default: '',
    },
    consentFlags: {
      type: consentFlagsSchema,
      default: () => ({}),
    },
    sourceRefs: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    // Server-only hidden blueprint & rubrics (never projected to API clients)
    blueprint: {
      type: blueprintSchema,
      select: false,
      default: undefined,
    },
    state: {
      type: stateSchema,
      default: undefined,
    },
    turns: {
      type: [turnSchema],
      default: [],
    },
    ledger: {
      type: [ledgerEntrySchema],
      default: [],
    },
    // Legacy v1 transcript & buddy messages kept for backward compatibility
    messages: {
      type: [interviewMessageSchema],
      default: [],
    },
    buddyMessages: {
      type: [buddyMessageSchema],
      default: [],
    },
    currentQuestionNumber: {
      type: Number,
      default: 1,
    },
    currentCodeSolution: {
      type: String,
      default: '',
    },
    currentCodeLanguage: {
      type: String,
      default: 'javascript',
    },
    // Supports both v1 scorecard and v2 Report schema
    scorecard: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    gradingError: {
      type: String,
      default: '',
    },
    totalTokensUsed: {
      type: Number,
      default: 0,
    },
    isSimulation: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

interviewSessionSchema.index({ userId: 1, createdAt: -1 });
interviewSessionSchema.index({ userId: 1, status: 1, createdAt: -1 });
interviewSessionSchema.index({ userId: 1, interviewType: 1, rubricVersion: 1, createdAt: -1 });

export const InterviewSession = mongoose.model('InterviewSession', interviewSessionSchema);
