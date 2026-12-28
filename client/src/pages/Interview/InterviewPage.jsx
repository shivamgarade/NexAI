import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, Menu } from 'lucide-react';
import { CreditBadge } from '@/components/common/CreditBadge';
import { IconButton } from '@/components/ui/IconButton';
import {
  InterviewSetup,
  InterviewArena,
  Scorecard,
} from '@/features/interview';
import { interviewApi } from '@/lib/api/interview.api';
import { useInterviewStore } from '@/store/interviewStore';
import { useWalletStore } from '@/store/walletStore';
import { useUiStore } from '@/store/uiStore';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils/cn';
import styles from './InterviewPage.module.scss';

export default function InterviewPage() {
  const navigate = useNavigate();
  const setDrawerOpen = useUiStore((state) => state.setDrawerOpen);
  const fetchWallet = useWalletStore((state) => state.fetchWallet);

  const {
    currentSession,
    activeQuestion,
    phases,
    messages,
    coachCard,
    isWrapped,
    revealedHints,
    activeHintsUsed,
    scorecard,
    gradingFailed,
    gradingErrorMessage,
    isStarting,
    isStreaming,
    isConcluding,
    interviewType,
    mode,
    role,
    difficulty,
    topic,
    selectedModel,
    consentFlags,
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
    setConsentFlag,
    dismissCoachCard,
    startInterview,
    sendResponse,
    stopStreaming,
    concludeInterview,
    retryGrading,
    requestHint,
    resetSession,
    fetchSessions,
    loadSession,
    toggleTts,
    speakInterviewerText,
  } = useInterviewStore();

  useEffect(() => {
    // Silently wake Render free-tier backend while user configures setup
    interviewApi.warmUpHealth();
    fetchSessions();
    fetchWallet();
  }, [fetchSessions, fetchWallet]);

  const handleStart = () => {
    startInterview({
      interviewType,
      mode,
      role,
      difficulty,
      topic,
      consentFlags,
      model: selectedModel,
      isSimulation,
    });
  };

  const handleRechargeClick = () => {
    navigate(ROUTES.WALLET);
  };

  const isArenaActive = Boolean(currentSession && !scorecard);

  useEffect(() => {
    if (!isArenaActive || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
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

  return (
    <div className={cn(styles.pageContainer, isArenaActive && styles.arenaPageContainer)}>
      {!isArenaActive && (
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
              <CreditBadge onClick={handleRechargeClick} size="sm" />
            </div>
          </div>
        </header>
      )}

      <div className={cn(styles.contentArea, isArenaActive && styles.arenaContentArea)}>
        {scorecard ? (
          <Scorecard
            session={currentSession}
            scorecard={scorecard}
            onReset={resetSession}
          />
        ) : currentSession ? (
          <InterviewArena
            session={currentSession}
            activeQuestion={activeQuestion}
            phases={phases}
            messages={messages}
            coachCard={coachCard}
            onDismissCoachCard={dismissCoachCard}
            isWrapped={isWrapped}
            revealedHints={revealedHints}
            activeHintsUsed={activeHintsUsed}
            onRequestHint={requestHint}
            gradingFailed={gradingFailed}
            gradingErrorMessage={gradingErrorMessage}
            onRetryGrading={retryGrading}
            isStreaming={isStreaming}
            isConcluding={isConcluding}
            onSendResponse={sendResponse}
            onStopStreaming={stopStreaming}
            onConclude={concludeInterview}
            onReset={resetSession}
            onOpenMenu={() => setDrawerOpen(true)}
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
            interviewType={interviewType}
            mode={mode}
            role={role}
            difficulty={difficulty}
            topic={topic}
            selectedModel={selectedModel}
            consentFlags={consentFlags}
            onInterviewTypeChange={(val) => {
              setSetupField('interviewType', val);
              if (val === 'capstone_viva') {
                setSetupField('role', 'MSBTE Capstone Viva');
                setSetupField('topic', 'MSBTE Capstone Viva Defense');
              } else if (role === 'MSBTE Capstone Viva') {
                setSetupField('role', 'Full-Stack Engineer');
              }
            }}
            onModeChange={(val) => setSetupField('mode', val)}
            onConsentChange={setConsentFlag}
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
