import { create } from 'zustand';
import { interviewApi } from '@/lib/api/interview.api.js';
import {
  streamInterviewResponse,
  streamInterviewClarify,
  sanitizeErrorMessage,
} from '@/lib/sse.js';
import { cancelSpeech as cancelClientSpeech } from '@/lib/utils/speechSynthesis.js';
import { playNeutralAckClip } from '@/lib/utils/ackClips.js';
import { stripInterviewMeta } from '@/lib/utils/interviewMeta.js';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/components/ui/Toast';

function sanitizeForSpeech(raw) {
  if (!raw) return '';
  return stripInterviewMeta(raw)
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/#{1,6}\s+/g, '')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*>\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getBestSpeechVoice() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;
  return (
    voices.find((v) => v.lang === 'en-IN' && v.name.includes('Natural')) ||
    voices.find((v) => v.lang.startsWith('en') && (v.name.includes('Natural') || v.name.includes('Online'))) ||
    voices.find((v) => v.name.includes('Google') && v.lang.startsWith('en')) ||
    voices.find((v) => v.lang === 'en-IN' || v.lang === 'en-US' || v.lang.startsWith('en')) ||
    voices[0] ||
    null
  );
}

function generateTurnId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `turn-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export const useInterviewStore = create((set, get) => ({
  // Past sessions history
  sessions: [],
  isLoadingSessions: false,

  // Setup form fields
  interviewType: 'role_qa', // 'role_qa' | 'capstone_viva' | 'system_design'
  mode: 'strict', // 'strict' | 'coach'
  role: 'Full-Stack Engineer',
  difficulty: 'mid',
  topic: 'MERN Stack Architecture & REST/WebSocket APIs',
  selectedModel: 'flash',
  isSimulation: false,
  consentFlags: {
    useResume: false,
    useProjectFiles: false,
    usePastWeaknesses: false,
  },

  // Active v2 session state
  currentSession: null,
  activeQuestion: null,
  phases: [],
  messages: [],
  buddyMessages: [],
  revealedHints: {}, // { [level]: hintText } for current active question
  activeHintsUsed: [],
  coachCard: null,
  isWrapped: false,
  scorecard: null,
  archivedLibraryItem: null,
  gradingFailed: false,
  gradingErrorMessage: '',

  // Loading & streaming indicators
  isStarting: false,
  isStreaming: false,
  isBuddyStreaming: false,
  isHintLoading: false,
  isConcluding: false,
  abortController: null,
  buddyAbortController: null,
  error: null,
  insufficientCredits: false,

  // Audio & Speech states
  isListening: false,
  isSpeaking: false,
  speakingSource: null, // 'candidate' | 'interviewer' | null
  isTtsEnabled: true,
  isTtsLoading: false,
  voiceEngine: 'edge',
  voiceName: 'en-US-ChristopherNeural',
  transcriptOpen: false,

  setSetupField: (field, value) => {
    set({ [field]: value });
  },

  setConsentFlag: (key, value) => {
    set((state) => ({
      consentFlags: {
        ...state.consentFlags,
        [key]: Boolean(value),
      },
    }));
  },

  toggleSimulation: () => {
    set((state) => ({ isSimulation: !state.isSimulation }));
  },

  setIsSimulation: (isSimulation) => {
    set({ isSimulation: Boolean(isSimulation) });
  },

  setIsListening: (isListening) => {
    set((state) => ({
      isListening,
      isSpeaking: isListening ? true : state.speakingSource === 'interviewer',
      speakingSource: isListening
        ? 'candidate'
        : state.speakingSource === 'candidate'
          ? null
          : state.speakingSource,
    }));
  },

  setIsSpeaking: (isSpeaking, source = null) => {
    set({ isSpeaking, speakingSource: source });
  },

  toggleTts: () => {
    set((state) => {
      const next = !state.isTtsEnabled;
      if (!next) get().cancelSpeech();
      return { isTtsEnabled: next };
    });
  },

  setVoiceEngine: (voiceEngine) => set({ voiceEngine }),
  setVoiceName: (voiceName) => set({ voiceName }),
  toggleVoiceEngine: () =>
    set((state) => ({ voiceEngine: state.voiceEngine === 'edge' ? 'gemini' : 'edge' })),
  toggleTranscript: () => set((state) => ({ transcriptOpen: !state.transcriptOpen })),
  dismissCoachCard: () => set({ coachCard: null }),

  fetchSessions: async () => {
    set({ isLoadingSessions: true });
    try {
      const res = await interviewApi.getInterviews();
      const payload = res?.data || res || {};
      set({ sessions: payload.interviews || res?.interviews || [], isLoadingSessions: false });
    } catch {
      set({ isLoadingSessions: false });
    }
  },

  loadSession: async (id) => {
    set({ isStarting: true, error: null, gradingFailed: false, gradingErrorMessage: '' });
    try {
      const res = await interviewApi.getInterviewById(id);
      const payload = res?.data || res || {};
      const session = payload.interview || res?.interview;
      if (!session) throw new Error('Session not found');

      set({
        currentSession: session,
        activeQuestion: session.activeQuestion || null,
        phases: session.phases || [],
        activeHintsUsed: session.activeHintsUsed || [],
        revealedHints: {},
        coachCard: null,
        isWrapped: session.state?.phase === 'wrapup',
        messages: session.messages || [],
        buddyMessages: session.buddyMessages || [],
        scorecard: session.scorecard || null,
        gradingFailed: session.status === 'grading',
        gradingErrorMessage: session.gradingError || '',
        interviewType: session.interviewType || 'role_qa',
        mode: session.mode || 'strict',
        role: session.role,
        difficulty: session.difficulty,
        topic: session.topic,
        isStarting: false,
      });
    } catch (err) {
      set({ isStarting: false, error: err.message });
      toast.error('Failed to load interview session');
    }
  },

  startInterview: async (config = {}) => {
    const interviewType = config.interviewType || get().interviewType || 'role_qa';
    const mode = config.mode || get().mode || 'strict';
    const role = (config.role || get().role || 'Full-Stack Engineer').trim();
    const difficulty =
      interviewType === 'capstone_viva' ? 'mid' : config.difficulty || get().difficulty || 'mid';
    const topic = (config.topic || get().topic || 'MERN Stack Architecture & REST/WebSocket APIs').trim();
    const model = config.model || get().selectedModel || 'flash';
    const consentFlags = config.consentFlags || get().consentFlags;
    const isSimulation =
      config.isSimulation !== undefined ? Boolean(config.isSimulation) : Boolean(get().isSimulation);

    set({
      isStarting: true,
      error: null,
      insufficientCredits: false,
      scorecard: null,
      archivedLibraryItem: null,
      coachCard: null,
      revealedHints: {},
      activeHintsUsed: [],
      isWrapped: false,
      gradingFailed: false,
      gradingErrorMessage: '',
    });

    try {
      const res = await interviewApi.startInterview({
        interviewType,
        mode,
        role,
        difficulty,
        topic,
        consentFlags,
        model,
        isSimulation,
      });

      const payload = res?.data || res || {};
      const session = payload.session || res?.session;
      const creditsRemaining = payload.creditsRemaining ?? res?.creditsRemaining;

      if (!session) throw new Error('No session returned from server');
      if (typeof creditsRemaining === 'number') {
        useAuthStore.getState().updateCredits(creditsRemaining);
      }

      set({
        currentSession: session,
        activeQuestion: session.activeQuestion || null,
        phases: session.phases || [],
        activeHintsUsed: session.activeHintsUsed || [],
        messages: session.messages || [],
        buddyMessages: session.buddyMessages || [],
        isStarting: false,
      });

      const spokenIntro = session.activeQuestion?.spoken || session.messages?.[0]?.content;
      if (spokenIntro && get().isTtsEnabled) {
        get().speakInterviewerText(spokenIntro);
      }

      toast.success(`Interview started (${mode === 'coach' ? 'Coach' : 'Strict'} mode).`);
    } catch (err) {
      const cleanMessage = sanitizeErrorMessage(
        err.response?.data?.error?.message || err.message || 'Failed to start interview',
      );
      set({
        isStarting: false,
        error: cleanMessage,
        insufficientCredits: err.response?.status === 402 || err.code === 'INSUFFICIENT_CREDITS',
      });
      toast.error(cleanMessage);
    }
  },

  sendResponse: async (payload) => {
    let content = '';
    let codeSolution = '';
    let language = 'javascript';
    let inputMode = 'text';
    let runResult = null;
    let action = 'answer';

    if (typeof payload === 'string') {
      content = payload;
    } else if (payload && typeof payload === 'object') {
      content = payload.content || '';
      codeSolution = payload.codeSolution || '';
      language = payload.language || 'javascript';
      inputMode = payload.inputMode || 'text';
      runResult = payload.runResult || null;
      action = payload.action || 'answer';
    }

    const trimmed = (content || '').trim();
    const hasCode = Boolean(codeSolution && codeSolution.trim());
    const session = get().currentSession;

    if (!session || get().isStreaming) return;
    if (action === 'answer' && !trimmed && !hasCode) return;

    const turnId = generateTurnId();

    // Play instant neutral ack audio clip on substantive voice/text submit to mask API latency
    if (action === 'answer' && get().isTtsEnabled && inputMode === 'voice') {
      playNeutralAckClip({ enabled: true });
    }

    const displaySubmission =
      action === 'skip'
        ? '[Skipped question]'
        : action === 'repeat'
          ? '[Requested repeat]'
          : hasCode
            ? `${trimmed ? trimmed + '\n\n' : ''}\`\`\`${language}\n${codeSolution.trim()}\n\`\`\``
            : trimmed;

    const userMessage = {
      role: 'user',
      content: displaySubmission,
      tokensUsed: 0,
      timestamp: new Date().toISOString(),
    };

    const assistantPlaceholder = {
      role: 'assistant',
      content: '',
      tokensUsed: 0,
      timestamp: new Date().toISOString(),
      isStreaming: true,
    };

    const abortController = new AbortController();
    const previousQId = get().activeQuestion?.id;

    set((state) => ({
      messages: [...state.messages, userMessage, assistantPlaceholder],
      isStreaming: true,
      abortController,
      error: null,
      coachCard: action === 'answer' ? null : state.coachCard,
      isSpeaking: true,
      speakingSource: 'interviewer',
    }));

    try {
      await streamInterviewResponse({
        interviewId: session._id,
        turnId,
        action,
        content: trimmed,
        codeSolution,
        language,
        inputMode,
        runResult,
        model: get().selectedModel,
        isSimulation: Boolean(session.isSimulation || get().isSimulation),
        signal: abortController.signal,
        onSay: (text) => {
          set((state) => {
            const msgs = [...state.messages];
            const lastMsg = msgs[msgs.length - 1];
            if (lastMsg && lastMsg.role === 'assistant') {
              msgs[msgs.length - 1] = {
                ...lastMsg,
                content: lastMsg.content + text,
              };
            }
            return { messages: msgs };
          });
        },
        onQuestion: (qPayload) => {
          const text = typeof qPayload === 'string' ? qPayload : qPayload?.text || '';
          const replaceText = Boolean(qPayload?.replaceText);
          set((state) => {
            const msgs = [...state.messages];
            const lastMsg = msgs[msgs.length - 1];
            if (lastMsg && lastMsg.role === 'assistant') {
              msgs[msgs.length - 1] = {
                ...lastMsg,
                content: replaceText || !lastMsg.content ? text : lastMsg.content,
              };
            }
            return { messages: msgs };
          });
        },
        onCoach: (card) => {
          set({ coachCard: card });
        },
        onState: (stateEvt) => {
          const nextQ = stateEvt?.activeQuestion || null;
          const movedQuestion = nextQ?.id && nextQ.id !== previousQId;
          set((prev) => ({
            activeQuestion: nextQ,
            isWrapped: Boolean(stateEvt?.wrapped),
            activeHintsUsed: stateEvt?.activeHintsUsed || [],
            revealedHints: movedQuestion ? {} : prev.revealedHints,
          }));
        },
        onDone: (doneData) => {
          const nextQ = doneData?.activeQuestion ?? get().activeQuestion;
          const updatedSession = doneData?.session || get().currentSession;
          const movedQuestion = nextQ?.id && nextQ.id !== previousQId;

          set((state) => {
            const msgs = [...state.messages];
            const lastMsg = msgs[msgs.length - 1];
            const finalText = doneData?.spoken || lastMsg?.content || '';
            if (lastMsg && lastMsg.role === 'assistant') {
              msgs[msgs.length - 1] = {
                ...lastMsg,
                content: finalText,
                requiresCode: Boolean(nextQ?.hasCode),
                suggestedLanguage: nextQ?.code?.language || null,
                starterCode: nextQ?.code?.starterCode || null,
                tokensUsed: doneData.tokensUsed || 0,
                isStreaming: false,
              };
            }
            return {
              currentSession: updatedSession,
              activeQuestion: nextQ,
              isWrapped: Boolean(doneData?.wrapped),
              coachCard: doneData?.coachCard ?? state.coachCard,
              activeHintsUsed: updatedSession?.activeHintsUsed || state.activeHintsUsed,
              revealedHints: movedQuestion ? {} : state.revealedHints,
              messages: msgs,
              isStreaming: false,
              abortController: null,
              isSpeaking: false,
              speakingSource: null,
            };
          });

          if (typeof doneData?.creditsRemaining === 'number') {
            useAuthStore.getState().updateCredits(doneData.creditsRemaining);
          }

          // Speak ONLY the clean `spoken` question line (never code or screen constraints)
          const spokenToRead = doneData?.spoken || nextQ?.spoken || '';
          if (spokenToRead && get().isTtsEnabled) {
            get().speakInterviewerText(spokenToRead);
          }
        },
        onError: (err) => {
          const cleanMessage = sanitizeErrorMessage(err.message || 'Stream error occurred');
          set((state) => {
            const msgs = [...state.messages];
            const lastMsg = msgs[msgs.length - 1];
            if (lastMsg && lastMsg.role === 'assistant') {
              msgs[msgs.length - 1] = { ...lastMsg, isStreaming: false, error: cleanMessage };
            }
            return {
              messages: msgs,
              isStreaming: false,
              abortController: null,
              error: cleanMessage,
              isSpeaking: false,
              speakingSource: null,
            };
          });
          if (err.name !== 'AbortError') toast.error(cleanMessage);
        },
      });
    } catch (err) {
      if (err.name !== 'AbortError') {
        const cleanMessage = sanitizeErrorMessage(err.message || 'Failed to send response');
        set((state) => {
          const msgs = [...state.messages];
          const lastMsg = msgs[msgs.length - 1];
          if (lastMsg && lastMsg.role === 'assistant') {
            msgs[msgs.length - 1] = { ...lastMsg, isStreaming: false };
          }
          return {
            messages: msgs,
            isStreaming: false,
            abortController: null,
            error: cleanMessage,
            isSpeaking: false,
            speakingSource: null,
          };
        });
        toast.error(cleanMessage);
      }
    }
  },

  requestHint: async (level) => {
    const session = get().currentSession;
    if (!session || get().isHintLoading) return;
    set({ isHintLoading: true });
    try {
      const res = await interviewApi.requestHint(session._id, level);
      const payload = res?.data || res || {};
      const hintText = payload.hint || '';
      const hintsUsed = payload.hintsUsed || [];
      set((state) => ({
        revealedHints: { ...state.revealedHints, [level]: hintText },
        activeHintsUsed: hintsUsed,
        isHintLoading: false,
      }));
      toast.info(`Hint ${level} unlocked (0 credits)`);
    } catch (err) {
      const msg = sanitizeErrorMessage(err.response?.data?.error?.message || err.message || 'Hint unavailable');
      set({ isHintLoading: false });
      toast.error(msg);
    }
  },

  askBuddy: async ({ query }) => {
    const trimmed = (query || '').trim();
    const session = get().currentSession;
    if (!trimmed || !session || get().isBuddyStreaming) return;

    const userMsg = {
      role: 'user',
      content: trimmed,
      hintLevel: 'clarify',
      timestamp: new Date().toISOString(),
    };
    const asstPlaceholder = {
      role: 'assistant',
      content: '',
      hintLevel: 'clarify',
      timestamp: new Date().toISOString(),
      isStreaming: true,
    };

    const buddyAbortController = new AbortController();
    set((state) => ({
      buddyMessages: [...(state.buddyMessages || []), userMsg, asstPlaceholder],
      isBuddyStreaming: true,
      buddyAbortController,
    }));

    try {
      await streamInterviewClarify({
        interviewId: session._id,
        query: trimmed,
        model: get().selectedModel,
        isSimulation: Boolean(session.isSimulation || get().isSimulation),
        signal: buddyAbortController.signal,
        onToken: (text) => {
          set((state) => {
            const bMsgs = [...(state.buddyMessages || [])];
            const last = bMsgs[bMsgs.length - 1];
            if (last && last.role === 'assistant') {
              bMsgs[bMsgs.length - 1] = { ...last, content: (last.content || '') + text };
            }
            return { buddyMessages: bMsgs };
          });
        },
        onDone: (doneData) => {
          if (typeof doneData?.creditsRemaining === 'number') {
            useAuthStore.getState().updateCredits(doneData.creditsRemaining);
          }
          set((state) => {
            const bMsgs = [...(state.buddyMessages || [])];
            const last = bMsgs[bMsgs.length - 1];
            if (last && last.role === 'assistant') {
              bMsgs[bMsgs.length - 1] = { ...last, isStreaming: false };
            }
            return { buddyMessages: bMsgs, isBuddyStreaming: false, buddyAbortController: null };
          });
        },
        onError: (err) => {
          const cleanMessage = sanitizeErrorMessage(err.message || 'Clarification unavailable');
          set((state) => {
            const bMsgs = [...(state.buddyMessages || [])];
            const last = bMsgs[bMsgs.length - 1];
            if (last && last.role === 'assistant') {
              bMsgs[bMsgs.length - 1] = {
                ...last,
                content: (last.content || '') + `\n\n*(Error: ${cleanMessage})*`,
                isStreaming: false,
              };
            }
            return { buddyMessages: bMsgs, isBuddyStreaming: false, buddyAbortController: null };
          });
        },
      });
    } catch {
      set({ isBuddyStreaming: false, buddyAbortController: null });
    }
  },

  stopStreaming: () => {
    const { abortController, isStreaming } = get();
    if (isStreaming && abortController) {
      abortController.abort();
      set((state) => {
        const msgs = [...state.messages];
        const lastMsg = msgs[msgs.length - 1];
        if (lastMsg && lastMsg.role === 'assistant') {
          msgs[msgs.length - 1] = { ...lastMsg, isStreaming: false };
        }
        return {
          messages: msgs,
          isStreaming: false,
          abortController: null,
          isSpeaking: false,
          speakingSource: null,
        };
      });
    }
  },

  concludeInterview: async () => {
    const session = get().currentSession;
    if (!session) return;

    get().cancelSpeech();
    set({ isConcluding: true, error: null, gradingFailed: false, gradingErrorMessage: '' });

    try {
      const model = get().selectedModel;
      const isSimulation = Boolean(session.isSimulation || get().isSimulation);
      const res = await interviewApi.concludeInterview(session._id, { model, isSimulation });
      const payload = res?.data || res || {};
      const updatedSession = payload.session || res?.session;
      const libraryItem = payload.libraryItem || res?.libraryItem;
      const creditsRemaining = payload.creditsRemaining ?? res?.creditsRemaining;

      if (!updatedSession) throw new Error('No updated session data received');
      if (typeof creditsRemaining === 'number') {
        useAuthStore.getState().updateCredits(creditsRemaining);
      }

      set({
        currentSession: updatedSession,
        scorecard: updatedSession.scorecard,
        archivedLibraryItem: libraryItem,
        isConcluding: false,
        gradingFailed: false,
      });

      toast.success(
        updatedSession.scorecard?.isIncomplete
          ? 'Session ended early — marked Incomplete.'
          : 'Interview graded! Report v2 saved to Library.',
      );
      get().fetchSessions().catch(() => {});
    } catch (err) {
      const cleanMessage = sanitizeErrorMessage(
        err.response?.data?.error?.message || err.message || 'Failed to grade interview',
      );
      set({
        isConcluding: false,
        gradingFailed: true,
        gradingErrorMessage: cleanMessage,
        error: cleanMessage,
      });
      toast.error(cleanMessage);
    }
  },

  retryGrading: async () => {
    const session = get().currentSession;
    if (!session) return;

    set({ isConcluding: true, error: null, gradingErrorMessage: '' });
    try {
      const res = await interviewApi.retryGrading(session._id);
      const payload = res?.data || res || {};
      const updatedSession = payload.session || res?.session;
      const libraryItem = payload.libraryItem || res?.libraryItem;
      const creditsRemaining = payload.creditsRemaining ?? res?.creditsRemaining;

      if (!updatedSession) throw new Error('No updated session data received');
      if (typeof creditsRemaining === 'number') {
        useAuthStore.getState().updateCredits(creditsRemaining);
      }

      set({
        currentSession: updatedSession,
        scorecard: updatedSession.scorecard,
        archivedLibraryItem: libraryItem,
        isConcluding: false,
        gradingFailed: false,
      });
      toast.success('Grading succeeded! Report ready.');
      get().fetchSessions().catch(() => {});
    } catch (err) {
      const cleanMessage = sanitizeErrorMessage(
        err.response?.data?.error?.message || err.message || 'Retry grading failed',
      );
      set({
        isConcluding: false,
        gradingFailed: true,
        gradingErrorMessage: cleanMessage,
      });
      toast.error(cleanMessage);
    }
  },

  cancelSpeech: () => {
    cancelClientSpeech();
    if (typeof window !== 'undefined') {
      if (window.__nexaiTtsAudio) {
        try {
          window.__nexaiTtsAudio.pause();
          window.__nexaiTtsAudio.currentTime = 0;
          window.__nexaiTtsAudio = null;
        } catch {
          // ignore
        }
      }
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    }
    set((state) => ({
      isSpeaking: state.isListening,
      speakingSource: state.isListening ? 'candidate' : null,
      isTtsLoading: false,
    }));
  },

  speakInterviewerText: async (text) => {
    if (!text || !get().isTtsEnabled) return;
    get().cancelSpeech();

    const spokenText = sanitizeForSpeech(text);
    if (!spokenText) return;

    const voice = get().voiceName || 'en-US-ChristopherNeural';
    const engine = 'edge';

    set({ isTtsLoading: true });
    try {
      const response = await interviewApi.synthesizeSpeech({
        text: spokenText,
        engine,
        voice,
        style: 'professional and engaging interviewer',
        sessionId: get().currentSession?._id,
      });

      const remainingCreditsHeader = response.headers?.['x-credits-remaining'];
      if (remainingCreditsHeader !== undefined && !Number.isNaN(Number(remainingCreditsHeader))) {
        useAuthStore.getState().updateCredits(Number(remainingCreditsHeader));
      }

      const audioBlob =
        response instanceof Blob
          ? response
          : response?.data instanceof Blob
            ? response.data
            : response?.data || response;

      if (audioBlob?.type && audioBlob.type.includes('json')) {
        throw new Error('TTS returned error JSON');
      }
      if (!audioBlob || (audioBlob.size !== undefined && audioBlob.size < 100)) {
        throw new Error('Empty audio received from TTS service');
      }

      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      window.__nexaiTtsAudio = audio;
      audio.onplay = () => {
        set({ isSpeaking: true, speakingSource: 'interviewer', isTtsLoading: false });
      };
      const cleanup = () => {
        URL.revokeObjectURL(audioUrl);
        if (window.__nexaiTtsAudio === audio) window.__nexaiTtsAudio = null;
        set((state) => ({
          isSpeaking: state.isListening,
          speakingSource: state.isListening ? 'candidate' : null,
          isTtsLoading: false,
        }));
      };
      audio.onended = cleanup;
      audio.onerror = cleanup;
      await audio.play();
    } catch {
      set({ isTtsLoading: false });
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          const utterance = new SpeechSynthesisUtterance(spokenText);
          const bestVoice = getBestSpeechVoice();
          if (bestVoice) utterance.voice = bestVoice;
          utterance.onstart = () => set({ isSpeaking: true, speakingSource: 'interviewer' });
          utterance.onend = () =>
            set((state) => ({
              isSpeaking: state.isListening,
              speakingSource: state.isListening ? 'candidate' : null,
            }));
          utterance.onerror = () =>
            set((state) => ({
              isSpeaking: state.isListening,
              speakingSource: state.isListening ? 'candidate' : null,
            }));
          window.speechSynthesis.speak(utterance);
        } catch {
          // ignore
        }
      }
    }
  },

  resetSession: () => {
    get().cancelSpeech();
    set({
      currentSession: null,
      activeQuestion: null,
      phases: [],
      messages: [],
      buddyMessages: [],
      revealedHints: {},
      activeHintsUsed: [],
      coachCard: null,
      isWrapped: false,
      scorecard: null,
      archivedLibraryItem: null,
      gradingFailed: false,
      gradingErrorMessage: '',
      error: null,
      isStreaming: false,
      isStarting: false,
      isConcluding: false,
      isTtsLoading: false,
    });
  },
}));
