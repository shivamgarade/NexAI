import { useState } from 'react';
import PropTypes from 'prop-types';
import {
  Layers,
  Zap,
  Cpu,
  GraduationCap,
  Play,
  Plus,
  Check,
  ChevronRight,
  Clock,
  Award,
  Bot,
  ShieldCheck,
  BookOpen,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatDate } from '@/lib/utils/formatDate';
import { cn } from '@/lib/utils/cn';
import styles from './InterviewSetup.module.scss';

const INTERVIEW_TYPES = [
  { id: 'role_qa', label: 'Role Q&A', desc: 'Bank-verified fundamentals, debug & trade-offs' },
  { id: 'capstone_viva', label: 'MSBTE Capstone Viva', desc: '7-phase oral defense & code ownership' },
];

const INTERVIEW_MODES = [
  { id: 'strict', label: 'Strict Mode', desc: 'Realistic neutral interview, counts in trends' },
  { id: 'coach', label: 'Coach Mode', desc: 'Feedback cards on close + L3 hints' },
];

const ROLE_PRESETS = [
  { id: 'Full-Stack Engineer', label: 'Full-Stack Engineer', icon: <Layers size={14} /> },
  { id: 'Frontend React', label: 'Frontend React', icon: <Zap size={14} /> },
  { id: 'Node.js Backend', label: 'Node.js Backend', icon: <Cpu size={14} /> },
];

const SENIORITY_LEVELS = [
  { id: 'junior', label: 'Junior / Student' },
  { id: 'mid', label: 'Mid-Level' },
  { id: 'senior', label: 'Senior / Lead' },
];

const QUICK_TOPICS = [
  { label: 'MERN APIs', value: 'MERN Stack Architecture & REST/WebSocket APIs' },
  { label: 'React Hooks', value: 'React Hooks, Closures & Performance' },
  { label: 'Node & Security', value: 'Node.js Async, Auth & MongoDB' },
  { label: 'MSBTE Defense', value: 'MSBTE Capstone Viva Defense' },
];

export function InterviewSetup({
  interviewType = 'role_qa',
  mode = 'strict',
  role,
  difficulty,
  topic,
  consentFlags = { useResume: false, useProjectFiles: false, usePastWeaknesses: false },
  onInterviewTypeChange,
  onModeChange,
  onConsentChange,
  onRoleChange,
  onDifficultyChange,
  onTopicChange,
  onStart,
  isStarting = false,
  sessions = [],
  onSelectSession,
  isSimulation = false,
  onToggleSimulation,
  voiceEngine = 'edge',
  onVoiceEngineChange,
}) {
  const isViva = interviewType === 'capstone_viva';
  const isPresetRole = ROLE_PRESETS.some((p) => p.id === role);
  const [customRoleMode, setCustomRoleMode] = useState(!isViva && !isPresetRole && Boolean(role));

  const gradedSessions = sessions.filter(
    (s) =>
      ['completed', 'graded'].includes(s.status) &&
      s.scorecard?.overallScore !== undefined &&
      !s.scorecard?.isIncomplete,
  );
  const avgScore =
    gradedSessions.length > 0
      ? Math.round(
          gradedSessions.reduce((acc, s) => acc + (s.scorecard.overallScore || 0), 0) /
            gradedSessions.length,
        )
      : null;

  const handleSelectPreset = (presetId) => {
    setCustomRoleMode(false);
    onRoleChange(presetId);
  };

  const handleCustomRoleClick = () => {
    setCustomRoleMode(true);
    if (isPresetRole) onRoleChange('');
  };

  return (
    <div className={styles.setupContainer}>
      <div className={styles.mainGrid}>
        <div className={styles.configColumn}>
          <Card className={styles.setupCard} padding="none">
            <div className={styles.headerArea}>
              <h2 className={styles.title}>Start Practice Interview</h2>
              <p className={styles.subtitle}>
                Bank-verified questions, adaptive follow-ups, and quote-verified readiness reports.
              </p>
            </div>

            {/* Interview Type */}
            <div className={styles.formGroup}>
              <label className={styles.groupLabel}>Interview Type</label>
              <div className={cn(styles.segmentedControl, styles.segmentedTwo)}>
                {INTERVIEW_TYPES.map((t) => {
                  const active = interviewType === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={cn(styles.segmentBtn, active && styles.segmentSelected)}
                      onClick={() => onInterviewTypeChange?.(t.id)}
                      title={t.desc}
                    >
                      <span className={styles.segmentInner}>
                        {t.id === 'capstone_viva' ? (
                          <GraduationCap size={14} className={styles.segmentIcon} />
                        ) : (
                          <BookOpen size={14} className={styles.segmentIcon} />
                        )}
                        <span className={styles.segmentLabel}>{t.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mode: Strict vs Coach */}
            <div className={styles.formGroup}>
              <label className={styles.groupLabel}>Session Mode</label>
              <div className={cn(styles.segmentedControl, styles.segmentedTwo)}>
                {INTERVIEW_MODES.map((m) => {
                  const active = mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={cn(styles.segmentBtn, active && styles.segmentSelected)}
                      onClick={() => onModeChange?.(m.id)}
                      title={m.desc}
                    >
                      <span className={styles.segmentInner}>
                        {m.id === 'strict' ? (
                          <ShieldCheck size={14} className={styles.segmentIcon} />
                        ) : (
                          <Award size={14} className={styles.segmentIcon} />
                        )}
                        <span className={styles.segmentLabel}>{m.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className={styles.modeHelper}>
                {mode === 'strict'
                  ? 'Neutral acknowledgments, no mid-turn verdicts, hints L1–L2 only.'
                  : 'Feedback card after each closed question + hints L1–L3 (excluded from trends).'}
              </p>
            </div>

            {/* Target Role (hidden when Viva preset selected) */}
            {!isViva && (
              <div className={styles.formGroup}>
                <label className={styles.groupLabel}>Target Role</label>
                <div className={styles.rolesGrid}>
                  {ROLE_PRESETS.map((preset) => {
                    const isSelected = !customRoleMode && role === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        className={cn(styles.rolePill, isSelected && styles.selected)}
                        onClick={() => handleSelectPreset(preset.id)}
                      >
                        <span className={styles.pillIcon}>{preset.icon}</span>
                        <span className={styles.pillLabel}>{preset.label}</span>
                        {isSelected && <Check size={13} className={styles.checkIcon} />}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    className={cn(styles.rolePill, customRoleMode && styles.selected)}
                    onClick={handleCustomRoleClick}
                  >
                    <Plus size={14} className={styles.pillIcon} />
                    <span className={styles.pillLabel}>Custom Role</span>
                    {customRoleMode && <Check size={13} className={styles.checkIcon} />}
                  </button>
                </div>

                {customRoleMode && (
                  <div className={styles.customRoleInput}>
                    <Input
                      placeholder="Enter custom role title (e.g., DevOps Engineer, Android Dev)"
                      value={role}
                      onChange={(e) => onRoleChange(e.target.value)}
                      autoFocus
                    />
                  </div>
                )}
              </div>
            )}

            {/* Seniority Level (hidden for MSBTE Capstone Viva) */}
            {!isViva && (
              <div className={styles.formGroup}>
                <label className={styles.groupLabel}>Seniority Level</label>
                <div className={styles.segmentedControl}>
                  {SENIORITY_LEVELS.map((lvl) => {
                    const isSelected = difficulty === lvl.id;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        className={cn(styles.segmentBtn, isSelected && styles.segmentSelected)}
                        onClick={() => onDifficultyChange(lvl.id)}
                      >
                        <span>{lvl.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Topic & Focus Area */}
            <div className={styles.formGroup}>
              <label className={styles.groupLabel}>Topic or Focus Area</label>
              <Input
                placeholder="e.g. MERN Stack Architecture, React Hooks, MSBTE Defense..."
                value={topic}
                onChange={(e) => onTopicChange(e.target.value)}
              />

              <div className={styles.quickTopicsRow}>
                <span className={styles.quickLabel}>Suggested:</span>
                <div className={styles.quickChips}>
                  {QUICK_TOPICS.map((t) => (
                    <button
                      key={t.label}
                      type="button"
                      className={cn(styles.chip, topic === t.value && styles.chipActive)}
                      onClick={() => onTopicChange(t.value)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Free-tier Privacy & Phase 3 Opt-in Hooks */}
            <div className={styles.consentBox}>
              <span className={styles.consentTitle}>Optional Context Grounding (Phase 3 Preview)</span>
              <p className={styles.consentNote}>
                Off by default. On free-tier Gemini API keys, prompts may be used to improve models.
              </p>
              <div className={styles.consentChecks}>
                <label className={styles.consentCheck}>
                  <input
                    type="checkbox"
                    checked={Boolean(consentFlags.useProjectFiles)}
                    onChange={(e) => onConsentChange?.('useProjectFiles', e.target.checked)}
                    disabled
                  />
                  <span>Include Project Workspace files (coming in Phase 3)</span>
                </label>
                <label className={styles.consentCheck}>
                  <input
                    type="checkbox"
                    checked={Boolean(consentFlags.useResume)}
                    onChange={(e) => onConsentChange?.('useResume', e.target.checked)}
                    disabled
                  />
                  <span>Include Library resume/PDF (coming in Phase 3)</span>
                </label>
              </div>
            </div>

            {/* Voice & Mode Settings */}
            <div className={styles.optionsRow}>
              <div className={styles.voiceSection}>
                <span className={styles.optionLabel}>Voice Engine</span>
                <div className={styles.voiceToggleGroup} role="group" aria-label="Voice Engine">
                  <button
                    type="button"
                    className={cn(styles.optionPill, voiceEngine === 'edge' && styles.optionPillActive)}
                    onClick={() => onVoiceEngineChange && onVoiceEngineChange('edge')}
                    aria-pressed={voiceEngine === 'edge'}
                  >
                    <Zap size={12} />
                    <span>Edge Neural (Free)</span>
                  </button>
                  <button
                    type="button"
                    className={cn(styles.optionPill, voiceEngine === 'gemini' && styles.optionPillActive)}
                    onClick={() => onVoiceEngineChange && onVoiceEngineChange('gemini')}
                    aria-pressed={voiceEngine === 'gemini'}
                  >
                    <Bot size={12} />
                    <span>Gemini TTS</span>
                  </button>
                </div>
              </div>

              {onToggleSimulation && (
                <div className={styles.modeSection}>
                  <span className={styles.optionLabel}>Runner</span>
                  <button
                    type="button"
                    className={cn(styles.simToggleBtn, isSimulation && styles.simActive)}
                    onClick={onToggleSimulation}
                    aria-pressed={isSimulation}
                  >
                    <Zap size={12} />
                    <span>{isSimulation ? 'Simulation (0 Credits)' : 'Live AI'}</span>
                  </button>
                </div>
              )}
            </div>

            <div className={styles.actionRow}>
              <Button
                variant="primary"
                size="lg"
                className={styles.startBtn}
                onClick={onStart}
                disabled={!role.trim() || !topic.trim() || isStarting}
                loading={isStarting}
                leftIcon={<Play size={16} />}
              >
                {isSimulation ? 'Enter Simulation Arena' : 'Start Practice Interview'}
              </Button>
            </div>
          </Card>
        </div>

        {/* Recent Sessions */}
        <div className={styles.historyColumn}>
          <Card className={styles.historyCard} padding="none">
            <div className={styles.historyHeader}>
              <div className={styles.historyTitleWrap}>
                <Clock size={16} />
                <h3 className={styles.historyTitle}>Recent Interviews</h3>
              </div>
              <div className={styles.historyStats}>
                <span className={styles.statsBadge}>
                  {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}
                </span>
                {avgScore !== null && <span className={styles.statsBadge}>Avg: {avgScore}%</span>}
              </div>
            </div>

            {sessions.length === 0 ? (
              <EmptyState
                icon={<Award size={32} />}
                title="No Interviews Yet"
                description="Start your first session to receive a quote-verified readiness report."
              />
            ) : (
              <div className={styles.sessionsList}>
                {sessions.slice(0, 5).map((sess) => {
                  const isGraded = ['completed', 'graded'].includes(sess.status);
                  const score = sess.scorecard?.overallScore;
                  const label = sess.scorecard?.displayLabel;
                  return (
                    <div
                      key={sess._id}
                      className={styles.sessionItem}
                      onClick={() => onSelectSession(sess._id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectSession(sess._id);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                    >
                      <div className={styles.sessionMain}>
                        <div className={styles.sessionTop}>
                          <span className={styles.sessionRole}>{sess.role}</span>
                          {sess.status === 'grading' ? (
                            <Badge tone="warning">Retry Grade</Badge>
                          ) : isGraded && score !== undefined ? (
                            <Badge tone={score >= 80 ? 'success' : score >= 65 ? 'accent' : 'warning'}>
                              {label ? `${score} · ${label}` : `${score}/100`}
                            </Badge>
                          ) : sess.status === 'incomplete' ? (
                            <Badge tone="warning">Incomplete</Badge>
                          ) : (
                            <Badge tone="accent">In Progress</Badge>
                          )}
                        </div>
                        <p className={styles.sessionTopic} title={sess.topic}>
                          {sess.topic}
                        </p>
                        <div className={styles.sessionMeta}>
                          <span className={styles.metaPill}>
                            {sess.interviewType === 'capstone_viva' ? 'Viva' : sess.difficulty}
                          </span>
                          {sess.mode && <span className={styles.metaPill}>{sess.mode}</span>}
                          <span className={styles.metaDate}>{formatDate(sess.createdAt)}</span>
                        </div>
                      </div>
                      <ChevronRight size={16} className={styles.sessionArrow} />
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

InterviewSetup.propTypes = {
  interviewType: PropTypes.string,
  mode: PropTypes.oneOf(['strict', 'coach']),
  role: PropTypes.string.isRequired,
  difficulty: PropTypes.oneOf(['junior', 'mid', 'senior']).isRequired,
  topic: PropTypes.string.isRequired,
  selectedModel: PropTypes.oneOf(['flash', 'pro']),
  consentFlags: PropTypes.object,
  onInterviewTypeChange: PropTypes.func,
  onModeChange: PropTypes.func,
  onConsentChange: PropTypes.func,
  onRoleChange: PropTypes.func.isRequired,
  onDifficultyChange: PropTypes.func.isRequired,
  onTopicChange: PropTypes.func.isRequired,
  onModelChange: PropTypes.func,
  onStart: PropTypes.func.isRequired,
  isStarting: PropTypes.bool,
  sessions: PropTypes.array,
  onSelectSession: PropTypes.func.isRequired,
  isSimulation: PropTypes.bool,
  onToggleSimulation: PropTypes.func,
  voiceEngine: PropTypes.oneOf(['edge', 'gemini']),
  onVoiceEngineChange: PropTypes.func,
};
