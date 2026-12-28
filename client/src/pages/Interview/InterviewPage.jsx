import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CreditCard, Mic, Menu, Zap } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import {
  InterviewSetup,
  InterviewArena,
  Scorecard,
} from '@/features/interview';
import { useInterviewStore } from '@/store/interviewStore';
import { useAuthStore } from '@/store/authStore';
import { useWalletStore } from '@/store/walletStore';
import { useUiStore } from '@/store/uiStore';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils/cn';
import styles from './InterviewPage.module.scss';

export default function InterviewPage() {
  const navigate = useNavigate();
  const setDrawerOpen = useUiStore((state) => state.setDrawerOpen);
  const user = useAuthStore((state) => state.user);
  const governance = useWalletStore((state) => state.governance);
  const fetchWallet = useWalletStore((state) => state.fetchWallet);

  const creditsRemaining = user?.wallet?.creditsRemaining ?? 0;
  const isQuotaMode = governance?.billingEnforcementMode !== 'credit_strict';
  const quotaRemaining = governance?.dailyRequestsRemaining ?? 1500;
  const quotaLimit = governance?.dailyGeminiQuotaLimit ?? 1500;

  const {
    currentSession,
    messages,
    scorecard,
    archivedLibraryItem,
    isStarting,
    isStreaming,
    isConcluding,
    role,
    difficulty,
    topic,
    selectedModel,
    isSimulation,
    toggleSimulation,
    sessions,
    isListening,
    setIsListening,
    isSpeaking,
    speakingSource,
    isTtsEnabled,
    isTtsLoading,
    voiceEngine,
    setVoiceEngine,
    setSetupField,
    startInterview,
    sendResponse,
    stopStreaming,
    concludeInterview,
    resetSession,
    fetchSessions,
    loadSession,
    toggleTts,
    speakInterviewerText,
  } = useInterviewStore();

  useEffect(() => {
    fetchSessions();
    fetchWallet();
  }, [fetchSessions, fetchWallet]);

  const handleStart = () => {
    startInterview({
      role,
      difficulty,
      topic,
      model: selectedModel,
      isSimulation,
    });
  };

  const handleRechargeClick = () => {
    navigate(ROUTES.WALLET);
  };

  const isArenaActive = Boolean(currentSession && !scorecard);

  // Lock outer window scroll only on desktop split-cockpit view so mobile/tablet can scroll naturally
  useEffect(() => {
    if (!isArenaActive || typeof window === 'undefined') {
      document.body.style.overflow = '';
      return undefined;
    }

    const mediaQuery = window.matchMedia('(min-width: 1024px)');
    const syncOverflow = () => {
      document.body.style.overflow = mediaQuery.matches ? 'hidden' : '';
    };
    syncOverflow();
    mediaQuery.addEventListener?.('change', syncOverflow);

    return () => {
      mediaQuery.removeEventListener?.('change', syncOverflow);
      document.body.style.overflow = '';
    };
  }, [isArenaActive]);

  const quotaTooltip = isQuotaMode
    ? `Daily Quota: ${quotaRemaining.toLocaleString()} / ${quotaLimit.toLocaleString()} calls remaining. Click to view usage.`
    : `Wallet Credits: ${creditsRemaining.toLocaleString()} remaining. Click to recharge.`;

  return (
    <div className={cn(styles.pageContainer, isArenaActive && styles.arenaPageContainer)}>
      {!currentSession && (
        <header className={styles.stickyHeader}>
          <div className={styles.commandRow}>
            <div className={styles.navLeft}>
              <div className={styles.mobileMenuBtn}>
                <IconButton
                  icon={<Menu size={18} />}
                  label="Open menu"
                  size="sm"
                  variant="ghost"
                  onClick={() => setDrawerOpen(true)}
                />
              </div>
              <div className={styles.titleBadge}>
                <Mic size={15} className={styles.titleIcon} />
                <span className={styles.titleText}>Interview Arena</span>
              </div>
            </div>

            <div className={styles.actionsGroup}>
              <button
                type="button"
                className={styles.creditPill}
                onClick={handleRechargeClick}
                title={quotaTooltip}
                aria-label={quotaTooltip}
              >
                {isQuotaMode ? (
                  <>
                    <Zap size={13} className={styles.quotaIcon} />
                    <span>
                      {quotaRemaining.toLocaleString()} / {quotaLimit.toLocaleString()}
                      <span className={styles.quotaSuffix}> daily</span>
                    </span>
                  </>
                ) : (
                  <>
                    <CreditCard size={13} />
                    <span>
                      {creditsRemaining.toLocaleString()}{' '}
                      {creditsRemaining === 1 ? 'credit' : 'credits'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </header>
      )}


      {/* Main Content View Switcher */}
      <div className={cn(styles.contentArea, isArenaActive && styles.arenaContentArea)}>
        {scorecard ? (
          <Scorecard
            session={currentSession}
            scorecard={scorecard}
            archivedLibraryItem={archivedLibraryItem}
            onReset={resetSession}
          />
        ) : currentSession ? (
          <InterviewArena
            session={currentSession}
            messages={messages}
            isStreaming={isStreaming}
            isConcluding={isConcluding}
            onSendResponse={sendResponse}
            onStopStreaming={stopStreaming}
            onConclude={concludeInterview}
            onReset={resetSession}
            isListening={isListening}
            setIsListening={setIsListening}
            isSpeaking={isSpeaking}
            speakingSource={speakingSource}
            isTtsEnabled={isTtsEnabled}
            isTtsLoading={isTtsLoading}
            voiceEngine={voiceEngine}
            onToggleVoiceEngine={setVoiceEngine}
            onToggleTts={toggleTts}
            onSpeakText={speakInterviewerText}
          />
        ) : (
          <InterviewSetup
            role={role}
            difficulty={difficulty}
            topic={topic}
            selectedModel={selectedModel}
            onRoleChange={(val) => setSetupField('role', val)}
            onDifficultyChange={(val) => setSetupField('difficulty', val)}
            onTopicChange={(val) => setSetupField('topic', val)}
            onModelChange={(val) => setSetupField('selectedModel', val)}
            onStart={handleStart}
            isStarting={isStarting}
            sessions={sessions}
            onSelectSession={loadSession}
            isSimulation={isSimulation}
            onToggleSimulation={toggleSimulation}
            voiceEngine={voiceEngine}
            onVoiceEngineChange={setVoiceEngine}
          />
        )}
      </div>
    </div>
  );
}
