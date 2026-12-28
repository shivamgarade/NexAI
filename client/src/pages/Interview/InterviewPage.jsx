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
    messages,
    scorecard,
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

      {/* Main Content View Switcher */}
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
            messages={messages}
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
