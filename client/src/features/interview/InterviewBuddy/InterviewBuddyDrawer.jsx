import { useState, useRef, useEffect } from 'react';
import PropTypes from 'prop-types';
import {
  Bot,
  X,
  Send,
  Lightbulb,
  Lock,
  HelpCircle,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { MarkdownRenderer } from '@/features/chat/MarkdownRenderer/MarkdownRenderer';
import { useInterviewStore } from '@/store/interviewStore';
import { cn } from '@/lib/utils/cn';
import styles from './InterviewBuddyDrawer.module.scss';

const HINT_TIERS = [
  { level: 1, label: 'Hint 1 · Nudge', impact: '-5 Indep.', coachOnly: false },
  { level: 2, label: 'Hint 2 · Direction', impact: '-10 Indep.', coachOnly: false },
  { level: 3, label: 'Hint 3 · Key Clue', impact: '-20 Indep.', coachOnly: true },
];

export function InterviewBuddyDrawer({ isOpen, onClose, mode = 'strict' }) {
  const {
    buddyMessages,
    isBuddyStreaming,
    isHintLoading,
    revealedHints,
    activeHintsUsed,
    requestHint,
    askBuddy,
  } = useInterviewStore();

  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, buddyMessages]);

  if (!isOpen) return null;

  const handleSendClarify = () => {
    const q = inputText.trim();
    if (!q || isBuddyStreaming) return;
    askBuddy({ query: q });
    setInputText('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendClarify();
    }
  };

  return (
    <div className={styles.drawerBackdrop} onClick={onClose} aria-hidden="true">
      <aside
        className={styles.drawerContainer}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Hints and Clarification"
      >
        <header className={styles.header}>
          <div className={styles.headerLeft}>
            <div className={styles.botIconWrap}>
              <Bot size={18} />
            </div>
            <div>
              <div className={styles.titleRow}>
                <h3 className={styles.title}>Hints & Clarify</h3>
                <Badge tone="accent" className={styles.guardrailBadge}>
                  <ShieldAlert size={11} className={styles.shieldIcon} />
                  {mode === 'coach' ? 'Coach Mode' : 'Strict Mode'}
                </Badge>
              </div>
              <p className={styles.subtitle}>
                Blueprint hints use 0 credits. Clarifications never reveal the rubric.
              </p>
            </div>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            title="Close drawer (Esc)"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </header>

        {/* Zero-token Blueprint Hints */}
        <div className={styles.quickHintsBar}>
          <div className={styles.quickHintChips}>
            {HINT_TIERS.map((h) => {
              const locked = h.coachOnly && mode !== 'coach';
              const revealed = Boolean(revealedHints?.[h.level]);
              const used = activeHintsUsed?.includes(h.level);
              return (
                <button
                  key={h.level}
                  type="button"
                  className={cn(styles.hintChip, (revealed || used) && styles.hintChipUsed)}
                  disabled={locked || isHintLoading || revealed}
                  onClick={() => requestHint(h.level)}
                  title={locked ? 'Available in Coach Mode only' : `Unlock ${h.label} (${h.impact})`}
                >
                  {locked ? (
                    <Lock size={12} className={styles.chipIcon} />
                  ) : (
                    <Lightbulb size={12} className={styles.chipIcon} />
                  )}
                  <span>{h.label}</span>
                  <span className={styles.hintImpact}>{locked ? 'Coach' : h.impact}</span>
                </button>
              );
            })}
          </div>

          {Object.keys(revealedHints || {}).length > 0 && (
            <div className={styles.revealedHintsStack}>
              {HINT_TIERS.filter((h) => revealedHints[h.level]).map((h) => (
                <div key={h.level} className={styles.revealedHintCard}>
                  <strong>{h.label}:</strong> {revealedHints[h.level]}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Rubric-free Clarify Messages */}
        <div className={styles.messagesScrollArea}>
          {buddyMessages.length === 0 ? (
            <div className={styles.emptyState}>
              <div className={styles.emptyGlowIcon}>
                <HelpCircle size={28} />
              </div>
              <h4 className={styles.emptyHeading}>Need wording clarified?</h4>
              <p className={styles.emptyText}>
                Ask a clarifying question about constraints or phrasing. It does not advance your
                question or lower your Independence score.
              </p>
            </div>
          ) : (
            <div className={styles.messagesList}>
              {buddyMessages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={idx}
                    className={cn(styles.messageBubble, isUser ? styles.userMsg : styles.buddyMsg)}
                  >
                    <div className={styles.msgHeader}>
                      <span className={styles.msgSender}>
                        {isUser ? 'You' : 'Clarification'}
                      </span>
                    </div>
                    <div className={styles.msgBody}>
                      {isUser ? (
                        <p className={styles.userText}>{msg.content}</p>
                      ) : (
                        <MarkdownRenderer content={msg.content} isStreaming={msg.isStreaming} />
                      )}
                    </div>
                  </div>
                );
              })}
              {isBuddyStreaming && (
                <div className={styles.streamingIndicator}>
                  <Loader2 size={14} className={styles.spin} />
                  <span>Clarifying...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        <footer className={styles.footer}>
          <div className={styles.inputContainer}>
            <textarea
              className={styles.textarea}
              placeholder="Clarify wording or constraints (no hints/answers)..."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              disabled={isBuddyStreaming}
            />
            <Button
              variant="primary"
              size="sm"
              className={styles.sendBtn}
              onClick={handleSendClarify}
              disabled={!inputText.trim() || isBuddyStreaming}
              leftIcon={isBuddyStreaming ? <Loader2 size={14} className={styles.spin} /> : <Send size={14} />}
            >
              Ask
            </Button>
          </div>
          <p className={styles.footerDisclaimer}>
            Clarifications are rubric-free and do not advance progress.
          </p>
        </footer>
      </aside>
    </div>
  );
}

InterviewBuddyDrawer.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  mode: PropTypes.oneOf(['strict', 'coach']),
};
