import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import PropTypes from 'prop-types';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  Square,
  Award,
  Copy,
  Bot,
  Clock,
  ArrowLeft,
  Plus,
  Zap,
  MoreHorizontal,
  ChevronDown,
  ChevronUp,
  Code2,
  Sparkles,
  FastForward,
  RotateCcw,
  FileText,
  Menu,
  Lightbulb,
  AlertTriangle,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Badge } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { InterviewCodeEditor, STARTER_TEMPLATES } from '../InterviewCodeEditor/InterviewCodeEditor';
import { InterviewBuddyDrawer } from '../InterviewBuddy/InterviewBuddyDrawer';
import { useWalletStore } from '@/store/walletStore';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { useWakeLock } from '@/hooks/useWakeLock';
import { toast } from '@/components/ui/Toast';
import { MarkdownRenderer } from '@/features/chat/MarkdownRenderer/MarkdownRenderer';
import {
  stripInterviewMeta,
  normalizeLanguage,
  inferRequiresCode,
  isUntouchedStarter,
} from '@/lib/utils/interviewMeta';
import { normalizeSpeechTerms } from '@/lib/utils/speechTerms';
import { cn } from '@/lib/utils/cn';
import styles from './InterviewArena.module.scss';

export function InterviewArena({
  session,
  activeQuestion = null,
  phases = [],
  messages = [],
  coachCard = null,
  onDismissCoachCard,
  isWrapped = false,
  activeHintsUsed = [],
  gradingFailed = false,
  gradingErrorMessage = '',
  onRetryGrading,
  isStreaming = false,
  isConcluding = false,
  onSendResponse,
  onStopStreaming,
  onConclude,
  onReset,
  onOpenMenu,
  isListening = false,
  setIsListening,
  isSpeaking = false,
  speakingSource = null,
  isTtsEnabled = true,
  voiceEngine = 'edge',
  onToggleVoiceEngine,
  onToggleTts,
  onSpeakText,
}) {
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState('notes');
  const [manualCodeOpen, setManualCodeOpen] = useState(false);
  const [codeLanguage, setCodeLanguage] = useState('javascript');
  const [codeContent, setCodeContent] = useState('');
  const [lastRunResult, setLastRunResult] = useState(null);
  const [responseText, setResponseText] = useState('');
  const [lastInputMode, setLastInputMode] = useState('text');
  const [speechNormalizedNotice, setSpeechNormalizedNotice] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isPastTurnsOpen, setIsPastTurnsOpen] = useState(false);
  const [isHintDrawerOpen, setIsHintDrawerOpen] = useState(false);
  const [showConcludeConfirm, setShowConcludeConfirm] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const governance = useWalletStore((state) => state.governance);
  const isQuotaMode = governance?.billingEnforcementMode !== 'credit_strict';
  useWakeLock(!isWrapped);

  const textareaRef = useRef(null);
  const menuRef = useRef(null);
  const typingTimerRef = useRef(null);
  const lastQuestionKeyRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTimer = (totalSeconds) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isMenuOpen]);

  const handleCandidateActivity = useCallback(() => {
    setIsTyping(true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => setIsTyping(false), 1500);
  }, []);

  // Reuse project's continuous useSpeechRecognition hook (en-IN, auto-restart until manual Done)
  const {
    isSupported: isSpeechSupported,
    isListening: hookListening,
    startListening,
    stopListening,
  } = useSpeechRecognition({
    lang: 'en-IN',
    continuous: true,
    onResult: (chunk) => {
      const normalized = normalizeSpeechTerms(chunk);
      if (normalized.changed) setSpeechNormalizedNotice(true);
      setResponseText((prev) => (prev ? `${prev} ${normalized.text}` : normalized.text));
      setLastInputMode('voice');
      handleCandidateActivity();
    },
    onError: (msg) => {
      if (msg === 'ios-timeout') {
        toast.error('Voice input stayed silent. Try again, open in Safari, or type.');
        return;
      }
      toast.error(msg || 'Microphone error');
    },
  });

  useEffect(() => {
    setIsListening?.(hookListening);
  }, [hookListening, setIsListening]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, []);

  const handleToggleMic = () => {
    if (!isSpeechSupported) {
      toast.info('Speech dictation is not supported in this browser. Please type your response.');
      return;
    }
    if (hookListening) {
      stopListening();
    } else {
      // Stop AI audio readout before candidate begins speaking
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      startListening();
      toast.info('Listening (en-IN)... Click Done when finished to review before sending.');
    }
  };

  const assistantMessages = useMemo(
    () => messages.filter((m) => m.role === 'assistant'),
    [messages],
  );
  const latestAssistantMessage = assistantMessages[assistantMessages.length - 1] || null;

  // Prefer v2 structured activeQuestion directly; fall back to legacy v1 message heuristic
  const questionHasCode = useMemo(() => {
    if (activeQuestion && typeof activeQuestion.hasCode === 'boolean') {
      return activeQuestion.hasCode;
    }
    return latestAssistantMessage ? inferRequiresCode(latestAssistantMessage) : false;
  }, [activeQuestion, latestAssistantMessage]);

  const currentSuggestedLang = useMemo(() => {
    const rawLang = activeQuestion?.code?.language || latestAssistantMessage?.suggestedLanguage;
    return normalizeLanguage(rawLang) || 'javascript';
  }, [activeQuestion?.code?.language, latestAssistantMessage?.suggestedLanguage]);

  const currentStarterCode = useMemo(() => {
    const raw = activeQuestion?.code?.starterCode || latestAssistantMessage?.starterCode;
    return typeof raw === 'string' && raw.trim() ? raw : null;
  }, [activeQuestion?.code?.starterCode, latestAssistantMessage?.starterCode]);

  const currentEntry = activeQuestion?.code?.entry || '';
  const currentVisibleTests = activeQuestion?.code?.visibleTests || [];

  const activeStarterTemplate = useMemo(() => {
    if (currentStarterCode && codeLanguage === currentSuggestedLang) {
      return currentStarterCode;
    }
    return STARTER_TEMPLATES[codeLanguage] || STARTER_TEMPLATES.javascript;
  }, [currentStarterCode, codeLanguage, currentSuggestedLang]);

  const baselineTemplates = useMemo(
    () => [
      activeStarterTemplate,
      currentStarterCode,
      STARTER_TEMPLATES[codeLanguage],
      ...Object.values(STARTER_TEMPLATES),
    ],
    [activeStarterTemplate, currentStarterCode, codeLanguage],
  );

  const hasSubstantiveCode = !isUntouchedStarter(codeContent, baselineTemplates);
  const hasSubstantiveText = Boolean(responseText && responseText.trim());
  const canSubmit = !isWrapped && (hasSubstantiveText || hasSubstantiveCode);
  const showCodeEditor = questionHasCode || manualCodeOpen;

  useEffect(() => {
    const qKey = activeQuestion?.id || `legacy-${assistantMessages.length}`;
    if (lastQuestionKeyRef.current === qKey) return;
    lastQuestionKeyRef.current = qKey;

    setManualCodeOpen(false);
    setLastRunResult(null);
    setSpeechNormalizedNotice(false);

    if (questionHasCode) {
      setCodeLanguage(currentSuggestedLang);
      setCodeContent(
        currentStarterCode || STARTER_TEMPLATES[currentSuggestedLang] || STARTER_TEMPLATES.javascript,
      );
      setActiveWorkspaceTab('code');
    } else {
      setCodeContent('');
      setActiveWorkspaceTab('notes');
    }
  }, [
    activeQuestion?.id,
    assistantMessages.length,
    questionHasCode,
    currentSuggestedLang,
    currentStarterCode,
  ]);

  const handleOpenManualCode = () => {
    setManualCodeOpen(true);
    setActiveWorkspaceTab('code');
    if (!codeContent.trim()) {
      setCodeContent(
        currentStarterCode || STARTER_TEMPLATES[codeLanguage] || STARTER_TEMPLATES.javascript,
      );
    }
  };

  const handleSubmit = (e) => {
    e?.preventDefault?.();
    if (!canSubmit || isStreaming) return;
    if (hookListening) stopListening();

    onSendResponse({
      action: 'answer',
      content: responseText,
      codeSolution: hasSubstantiveCode ? codeContent : '',
      language: codeLanguage,
      inputMode: lastInputMode,
      runResult: lastRunResult,
    });

    setResponseText('');
    setLastInputMode('text');
    setSpeechNormalizedNotice(false);
  };

  const handleSkipQuestion = () => {
    if (isStreaming || isWrapped) return;
    if (hookListening) stopListening();
    onSendResponse({ action: 'skip' });
    setResponseText('');
    setLastInputMode('text');
    setSpeechNormalizedNotice(false);
  };

  const handleRepeatQuestion = () => {
    if (isStreaming || isWrapped) return;
    onSendResponse({ action: 'repeat' });
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleCopyTranscript = async () => {
    if (!messages || messages.length === 0) return;
    const transcriptText = messages
      .map(
        (m) =>
          `[${m.role === 'assistant' ? 'EXAMINER' : 'CANDIDATE'} - ${new Date(
            m.timestamp || Date.now(),
          ).toLocaleTimeString()}]\n${stripInterviewMeta(m.content)}\n`,
      )
      .join('\n---\n\n');
    try {
      await navigator.clipboard.writeText(transcriptText);
      toast.success('Complete interview transcript copied to clipboard');
    } catch {
      toast.error('Failed to copy transcript');
    }
  };

  const earlierTurns = useMemo(() => {
    if (messages.length <= 1) return [];
    const pairs = [];
    let currentPair = null;
    messages.slice(0, -1).forEach((msg) => {
      if (msg.role === 'assistant') {
        if (currentPair) pairs.push(currentPair);
        currentPair = { question: stripInterviewMeta(msg.content), answer: null };
      } else if (msg.role === 'user' && currentPair) {
        currentPair.answer = msg.content;
        pairs.push(currentPair);
        currentPair = null;
      }
    });
    if (currentPair) pairs.push(currentPair);
    return pairs;
  }, [messages]);

  const activePhaseId = isWrapped
    ? 'wrapup'
    : activeQuestion?.phase || session?.state?.phase || 'warmup';
  const activePhaseIndex = phases.findIndex((p) => p.id === activePhaseId);
  const currentPhaseLabel =
    isWrapped
      ? 'Wrap-up'
      : phases[activePhaseIndex]?.label || activePhaseId.replace(/_/g, ' ');

  const displaySpoken = latestAssistantMessage
    ? stripInterviewMeta(latestAssistantMessage.content)
    : activeQuestion?.spoken || '';
  const displayScreen = activeQuestion?.screen || '';

  const estimatedCreditsUsed = Math.max(1, Math.ceil(messages.length / 2));
  const isAiSpeaking = Boolean(isStreaming || (isSpeaking && speakingSource === 'interviewer'));
  const isCandidateActive = Boolean(isListening || hookListening || isTyping || (isSpeaking && speakingSource === 'candidate'));

  return (
    <div className={styles.arenaContainer}>
      {/* Top Bar */}
      <header className={styles.topBar}>
        <div className={styles.navGroup}>
          {onOpenMenu && (
            <div className={styles.mobileMenuBtn}>
              <IconButton
                icon={<Menu size={18} />}
                label="Open menu"
                size="sm"
                variant="ghost"
                onClick={onOpenMenu}
              />
            </div>
          )}

          {onReset && (
            <button
              type="button"
              className={styles.backButton}
              onClick={onReset}
              title="Return to Interview Setup"
              aria-label="Back to Setup"
            >
              <ArrowLeft size={14} />
              <span className={styles.backBtnLabel}>Setup</span>
            </button>
          )}

          <div className={styles.roleIdentity}>
            <span className={styles.roleTitle}>{session?.role || 'Practice Interview'}</span>
            <span className={styles.dotSeparator}>·</span>
            <Badge tone="accent" className={styles.difficultyBadge}>
              {session?.mode === 'coach' ? 'Coach' : 'Strict'}
            </Badge>
            {session?.interviewType !== 'capstone_viva' && (
              <Badge tone="neutral" className={styles.difficultyBadge}>
                {session?.difficulty}
              </Badge>
            )}
          </div>
        </div>

        {/* Center: Phase Progress (replaces static Q X/5) */}
        <div className={styles.progressCenter}>
          <div className={styles.phaseStrip} aria-label="Interview phases">
            <span className={styles.questionCounter}>{currentPhaseLabel}</span>
            {phases.length > 0 && (
              <div className={styles.phaseDots}>
                {phases.map((p, idx) => (
                  <span
                    key={p.id}
                    className={cn(
                      styles.phaseDot,
                      idx < activePhaseIndex && styles.phaseDone,
                      p.id === activePhaseId && styles.phaseCurrent,
                      isWrapped && styles.phaseDone,
                    )}
                    title={p.label}
                  />
                ))}
              </div>
            )}
          </div>

          <div className={styles.sessionMetrics}>
            <div className={styles.timerPill} title="Elapsed Interview Time">
              <span className={styles.liveRecordDot} />
              <Clock size={12} />
              <span>{formatTimer(elapsedSeconds)}</span>
            </div>
            <span className={styles.creditEstimateNotice}>
              {isQuotaMode ? 'Quota Mode' : `~${estimatedCreditsUsed} cr`}
            </span>
          </div>
        </div>

        {/* Right: Hints + Conclude + More Menu */}
        <div className={styles.topBarRight}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsHintDrawerOpen(true)}
            leftIcon={<Lightbulb size={14} />}
          >
            Hints{activeHintsUsed.length > 0 ? ` (${activeHintsUsed.length})` : ''}
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowConcludeConfirm(true)}
            loading={isConcluding}
            disabled={isStreaming || isConcluding}
            className={styles.outlinedConcludeBtn}
            leftIcon={<Award size={14} />}
          >
            Conclude
          </Button>

          <div className={styles.moreMenuWrap} ref={menuRef}>
            <button
              type="button"
              className={cn(styles.moreMenuBtn, isMenuOpen && styles.menuOpen)}
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              aria-label="More Options"
            >
              <MoreHorizontal size={16} />
            </button>

            {isMenuOpen && (
              <div className={styles.dropdownPopover} role="menu">
                <div className={styles.dropdownSection}>
                  <span className={styles.dropdownSectionTitle}>Voice Engine</span>
                  <div className={styles.engineSelectRow}>
                    <button
                      type="button"
                      className={cn(styles.engineOptionBtn, voiceEngine === 'edge' && styles.engineOptionActive)}
                      onClick={() => onToggleVoiceEngine?.('edge')}
                    >
                      <Zap size={12} />
                      <span>Edge Neural (Free)</span>
                    </button>
                    <button
                      type="button"
                      className={cn(styles.engineOptionBtn, voiceEngine === 'gemini' && styles.engineOptionActive)}
                      onClick={() => onToggleVoiceEngine?.('gemini')}
                    >
                      <Bot size={12} />
                      <span>Gemini TTS</span>
                    </button>
                  </div>
                </div>
                <div className={styles.dropdownDivider} />
                <button type="button" className={styles.dropdownItem} onClick={() => onToggleTts()}>
                  {isTtsEnabled ? <VolumeX size={14} /> : <Volume2 size={14} />}
                  <span>{isTtsEnabled ? 'Mute AI Voice' : 'Unmute AI Voice'}</span>
                </button>
                <button
                  type="button"
                  className={styles.dropdownItem}
                  onClick={() => {
                    handleCopyTranscript();
                    setIsMenuOpen(false);
                  }}
                >
                  <Copy size={14} />
                  <span>Copy Full Transcript</span>
                </button>
                {onReset && (
                  <button
                    type="button"
                    className={styles.dropdownItem}
                    onClick={() => {
                      setIsMenuOpen(false);
                      onReset();
                    }}
                  >
                    <Plus size={14} />
                    <span>Practice New Session</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Honest Grading Failure Recovery Banner (never fabricates scores) */}
      {gradingFailed && (
        <div className={styles.gradingRetryBanner} role="alert">
          <div className={styles.gradingRetryText}>
            <AlertTriangle size={15} />
            <span>
              <strong>Grading paused:</strong> {gradingErrorMessage || 'Could not validate grader output.'} Your session transcript is safe.
            </span>
          </div>
          <Button
            variant="primary"
            size="sm"
            loading={isConcluding}
            onClick={() => onRetryGrading?.()}
          >
            Retry Grading
          </Button>
        </div>
      )}

      {/* Split Cockpit */}
      <main className={styles.splitCockpit}>
        {/* Left: Spoken Prompt + On-Screen Context + Coach Card */}
        <section className={styles.problemPane}>
          {coachCard && (
            <div className={styles.coachCardBanner} role="status">
              <div className={styles.coachCardHead}>
                <span>Coach Feedback · Previous Question</span>
                <button
                  type="button"
                  className={styles.coachDismissBtn}
                  onClick={() => onDismissCoachCard?.()}
                  aria-label="Dismiss coach feedback"
                >
                  <X size={14} />
                </button>
              </div>
              <p className={styles.coachGood}>✓ {coachCard.strength}</p>
              <p className={styles.coachMiss}>! {coachCard.missing}</p>
              {coachCard.modelAnswer && (
                <p className={styles.coachModel}>
                  <strong>Model answer:</strong> {coachCard.modelAnswer}
                </p>
              )}
            </div>
          )}

          <div className={styles.problemCard}>
            <div className={styles.problemHeader}>
              <div className={styles.problemMetaLeft}>
                <span className={styles.questionBadge}>{currentPhaseLabel}</span>
                <div className={styles.topicPill}>
                  <Sparkles size={12} />
                  <span>{activeQuestion?.competency || session?.topic || 'Screening'}</span>
                </div>
              </div>

              <div className={styles.audioStatusWrap}>
                {isAiSpeaking ? (
                  <div className={styles.aiSpeakingBadge}>
                    <span className={styles.waveBar} />
                    <span className={styles.waveBar} />
                    <span className={styles.waveBar} />
                    <span>Speaking...</span>
                  </div>
                ) : (
                  <div className={styles.aiReadyBadge}>
                    <span className={styles.readyDot} />
                    <span>Ready</span>
                  </div>
                )}

                {displaySpoken && !isStreaming && (
                  <button
                    type="button"
                    className={styles.replayMiniBtn}
                    onClick={() => onSpeakText(displaySpoken)}
                    title="Replay audio"
                    aria-label="Replay audio"
                  >
                    <Volume2 size={12} />
                    <span>Replay</span>
                  </button>
                )}
              </div>
            </div>

            <div className={styles.problemBody}>
              {/* Spoken channel (short, clean prose) */}
              {displaySpoken ? (
                <div className={styles.calloutBlock}>
                  <span className={styles.calloutAccent} />
                  <div className={styles.calloutContent}>
                    <MarkdownRenderer content={displaySpoken} isStreaming={isStreaming} />
                  </div>
                </div>
              ) : (
                <p className={styles.placeholderPrompt}>Formulating next question...</p>
              )}

              {/* Screen channel (code snippets, constraints, debugging cards) */}
              {displayScreen && !isWrapped && (
                <div className={styles.screenContextBlock}>
                  <MarkdownRenderer content={displayScreen} />
                </div>
              )}

              {isWrapped && (
                <div className={styles.wrappedBox}>
                  <p>All planned questions are complete.</p>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => onConclude()}
                    loading={isConcluding}
                    leftIcon={<Award size={14} />}
                  >
                    Generate Readiness Report
                  </Button>
                </div>
              )}

              {isStreaming && (
                <div className={styles.typingWave}>
                  <span className={styles.dot} />
                  <span className={styles.dot} />
                  <span className={styles.dot} />
                </div>
              )}
            </div>
          </div>

          {earlierTurns.length > 0 && (
            <div className={styles.pastTurnsAccordion}>
              <button
                type="button"
                className={styles.accordionHeaderBtn}
                onClick={() => setIsPastTurnsOpen(!isPastTurnsOpen)}
                aria-expanded={isPastTurnsOpen}
              >
                <div className={styles.accordionTitle}>
                  {isPastTurnsOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  <span>Earlier Turns ({earlierTurns.length})</span>
                </div>
                <span className={styles.accordionHint}>
                  {isPastTurnsOpen ? 'Collapse' : 'Review previous Q&A'}
                </span>
              </button>

              {isPastTurnsOpen && (
                <div className={styles.pastTurnsContent}>
                  {earlierTurns.map((turn, idx) => (
                    <div key={idx} className={styles.pastTurnItem}>
                      <div className={styles.pastQuestionBox}>
                        <span className={styles.pastSpeakerLabel}>Turn {idx + 1} Examiner</span>
                        <p className={styles.pastText}>{turn.question}</p>
                      </div>
                      {turn.answer && (
                        <div className={styles.pastAnswerBox}>
                          <span className={styles.pastCandidateLabel}>You</span>
                          <p className={styles.pastText}>{turn.answer}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: Code Editor / Reviewed Voice & Text Explanation */}
        <section
          className={cn(
            styles.workspacePane,
            isAiSpeaking && styles.glowRight,
            isCandidateActive && styles.glowLeft,
          )}
        >
          <div className={styles.workspaceTabBar}>
            <div className={styles.tabGroup}>
              {showCodeEditor && (
                <button
                  type="button"
                  className={cn(styles.tabButton, activeWorkspaceTab === 'code' && styles.activeTab)}
                  onClick={() => setActiveWorkspaceTab('code')}
                >
                  <Code2 size={13} />
                  <span>Code Solution</span>
                </button>
              )}

              <button
                type="button"
                className={cn(
                  styles.tabButton,
                  (!showCodeEditor || activeWorkspaceTab === 'notes') && styles.activeTab,
                )}
                onClick={() => setActiveWorkspaceTab('notes')}
              >
                <FileText size={13} />
                <span>Explanation</span>
              </button>
            </div>

            <div className={styles.workspaceStatusBadge}>
              {!showCodeEditor && (
                <button
                  type="button"
                  className={styles.addSnippetLink}
                  onClick={handleOpenManualCode}
                >
                  <Code2 size={12} />
                  <span>Add code snippet</span>
                </button>
              )}
              {isAiSpeaking && <span className={styles.aiTurnBadge}>AI Turn</span>}
              {isCandidateActive && <span className={styles.candidateTurnBadge}>Your Turn</span>}
            </div>
          </div>

          <div className={styles.workspaceCanvas}>
            {showCodeEditor && activeWorkspaceTab === 'code' ? (
              <div className={styles.editorWrap}>
                <InterviewCodeEditor
                  code={codeContent}
                  onChange={(val) => {
                    setCodeContent(val);
                    handleCandidateActivity();
                  }}
                  language={codeLanguage}
                  onLanguageChange={setCodeLanguage}
                  starterCode={currentStarterCode}
                  suggestedLanguage={currentSuggestedLang}
                  entry={currentEntry}
                  visibleTests={currentVisibleTests}
                  onRunResult={setLastRunResult}
                  isExecuting={isStreaming}
                  embedded
                />
              </div>
            ) : (
              <div className={styles.notesWrap}>
                {speechNormalizedNotice && (
                  <div className={styles.sttNotice}>
                    <span>Voice terms normalized (review before submitting).</span>
                    <button
                      type="button"
                      className={styles.sttDismiss}
                      onClick={() => setSpeechNormalizedNotice(false)}
                      aria-label="Dismiss notice"
                    >
                      <X size={12} />
                    </button>
                  </div>
                )}
                <textarea
                  ref={textareaRef}
                  className={styles.notesTextarea}
                  placeholder={
                    hookListening
                      ? 'Listening (en-IN)... Click "Done Speaking" below to review before submitting.'
                      : 'Explain your reasoning, trade-offs, or answer here (Ctrl+Enter to submit)...'
                  }
                  value={responseText}
                  onChange={(e) => {
                    setResponseText(e.target.value);
                    if (!hookListening) setLastInputMode('text');
                    handleCandidateActivity();
                  }}
                  onKeyDown={handleKeyDown}
                  disabled={isStreaming}
                />
              </div>
            )}
          </div>

          <div className={styles.actionBar}>
            <div className={styles.actionLeft}>
              <button
                type="button"
                className={cn(
                  styles.micButton,
                  hookListening && styles.recordingActive,
                  !isSpeechSupported && styles.disabledMic,
                )}
                onClick={handleToggleMic}
                aria-label={hookListening ? 'Done speaking' : 'Start voice dictation'}
              >
                {hookListening ? <MicOff size={14} /> : <Mic size={14} />}
                <span>{hookListening ? 'Done Speaking' : 'Voice Dictate (en-IN)'}</span>
              </button>
            </div>

            <div className={styles.actionRight}>
              <button
                type="button"
                className={styles.skipQuestionBtn}
                onClick={handleRepeatQuestion}
                disabled={isStreaming || isWrapped}
                title="Repeat current question (0 credits)"
              >
                <RotateCcw size={13} />
                <span>Repeat</span>
              </button>

              <button
                type="button"
                className={styles.skipQuestionBtn}
                onClick={handleSkipQuestion}
                disabled={isStreaming || isWrapped}
                title="Skip this question (0 credits)"
              >
                <FastForward size={13} />
                <span>Skip</span>
              </button>

              {isStreaming ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onStopStreaming}
                  leftIcon={<Square size={13} />}
                >
                  Stop
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleSubmit}
                  className={styles.submitAnswerBtn}
                  leftIcon={<Send size={13} />}
                  disabled={isStreaming || !canSubmit}
                >
                  {showCodeEditor ? 'Submit Solution' : 'Submit Answer'}
                </Button>
              )}
            </div>
          </div>
        </section>
      </main>

      <InterviewBuddyDrawer
        isOpen={isHintDrawerOpen}
        onClose={() => setIsHintDrawerOpen(false)}
        mode={session?.mode || 'strict'}
      />

      <ConfirmDialog
        open={showConcludeConfirm}
        title="Conclude Practice Interview?"
        description="Ready to submit your session for de-contaminated rubric grading? Scores are calculated deterministically from verified quotes."
        confirmLabel="Conclude & Grade"
        cancelLabel="Continue Interview"
        tone="primary"
        loading={isConcluding}
        onConfirm={() => {
          setShowConcludeConfirm(false);
          onConclude();
        }}
        onCancel={() => setShowConcludeConfirm(false)}
      />
    </div>
  );
}

InterviewArena.propTypes = {
  session: PropTypes.object,
  activeQuestion: PropTypes.object,
  phases: PropTypes.array,
  messages: PropTypes.array,
  coachCard: PropTypes.object,
  onDismissCoachCard: PropTypes.func,
  isWrapped: PropTypes.bool,
  activeHintsUsed: PropTypes.array,
  gradingFailed: PropTypes.bool,
  gradingErrorMessage: PropTypes.string,
  onRetryGrading: PropTypes.func,
  isStreaming: PropTypes.bool,
  isConcluding: PropTypes.bool,
  onSendResponse: PropTypes.func.isRequired,
  onStopStreaming: PropTypes.func,
  onConclude: PropTypes.func.isRequired,
  onReset: PropTypes.func,
  onOpenMenu: PropTypes.func,
  isListening: PropTypes.bool,
  setIsListening: PropTypes.func,
  isSpeaking: PropTypes.bool,
  speakingSource: PropTypes.string,
  isTtsEnabled: PropTypes.bool,
  isTtsLoading: PropTypes.bool,
  voiceEngine: PropTypes.string,
  onToggleVoiceEngine: PropTypes.func,
  onToggleTts: PropTypes.func,
  onSpeakText: PropTypes.func,
};
