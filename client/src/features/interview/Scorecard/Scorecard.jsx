import { useState } from 'react';
import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  Bookmark,
  Copy,
  Check,
  Target,
  ArrowLeft,
  Plus,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { toast } from '@/components/ui/Toast';
import { ROUTES } from '@/constants/routes';
import { usePromptStore } from '@/store/promptStore';
import { cn } from '@/lib/utils/cn';
import styles from './Scorecard.module.scss';

export function Scorecard({ session, scorecard, onReset }) {
  const navigate = useNavigate();
  const [hasCopied, setHasCopied] = useState(false);
  const [openQuestionId, setOpenQuestionId] = useState(null);

  if (!scorecard) {
    return (
      <div className={styles.scorecardContainer}>
        <Card className={styles.loadingCard} padding="lg">
          <p>No evaluation report available.</p>
          <Button variant="primary" onClick={onReset}>
            Return to Setup
          </Button>
        </Card>
      </div>
    );
  }

  const isV2 = scorecard.reportVersion === 2;
  const {
    overallScore = 0,
    rating = 'Hire',
    displayLabel = '',
    confidence = null,
    independence = null,
    levelReached = '',
    fixFirst = '',
    dimensions = null,
    categories = {},
    strengths = [],
    improvements = [],
    summary = '',
    recommendedTopics = [],
    perQuestion = [],
  } = scorecard;

  const shownLabel = displayLabel || rating;

  const getScoreTone = (score) => {
    if (score >= 80) return 'success';
    if (score >= 65) return 'accent';
    if (score >= 45) return 'warning';
    return 'danger';
  };

  const getScoreColorClass = (score) => {
    if (score >= 80) return styles.scoreSuccess;
    if (score >= 65) return styles.scoreAccent;
    if (score >= 45) return styles.scoreWarning;
    return styles.scoreDanger;
  };

  const getScoreFillClass = (score) => {
    if (score >= 80) return styles.fillSuccess;
    if (score >= 65) return styles.fillAccent;
    if (score >= 45) return styles.fillWarning;
    return styles.fillDanger;
  };

  const getScoreTextClass = (score) => {
    if (score >= 80) return styles.textSuccess;
    if (score >= 65) return styles.textAccent;
    if (score >= 45) return styles.textWarning;
    return styles.textDanger;
  };

  const dimensionEntries =
    isV2 && dimensions && Object.keys(dimensions).length > 0
      ? Object.values(dimensions)
      : [
          { key: 'technicalAccuracy', label: 'Technical Accuracy', score: categories.technicalAccuracy ?? 0 },
          { key: 'problemSolving', label: 'Problem Solving & Reasoning', score: categories.problemSolving ?? 0 },
          { key: 'communication', label: 'Communication & Articulation', score: categories.communication ?? 0 },
          { key: 'systemDesign', label: 'System Design & Trade-offs', score: categories.systemDesign ?? 0 },
        ];

  const handleCopyReport = async () => {
    const breakdown = dimensionEntries.map((d) => `- ${d.label}: ${d.score}%`).join('\n');
    const report = `--- NEXAI PRACTICE INTERVIEW REPORT ---
Role: ${session?.role || 'Practice Interview'}
Topic: ${session?.topic || ''}
Overall Score: ${overallScore}/100 (${shownLabel})${confidence ? `\nConfidence: ${confidence}` : ''}${independence ? `\nIndependence: ${independence.score}% (${independence.label})` : ''}

DIMENSION BREAKDOWN:
${breakdown}

KEY STRENGTHS:
${strengths.map((s) => `• ${s}`).join('\n')}

AREAS FOR IMPROVEMENT:
${improvements.map((i) => `• ${i}`).join('\n')}

SUMMARY:
${summary}`;

    try {
      await navigator.clipboard.writeText(report);
      setHasCopied(true);
      toast.success('Report copied to clipboard');
      setTimeout(() => setHasCopied(false), 2500);
    } catch {
      toast.error('Failed to copy report');
    }
  };

  const handleViewInLibrary = () => {
    navigate(`${ROUTES.LIBRARY}?tab=interviews`);
  };

  // Seed Prompt Vault cards directly from missed keypoints (0 model calls!)
  const handleGenerateStudyPrompts = async () => {
    const sourceItems =
      improvements.length > 0 ? improvements.slice(0, 3) : recommendedTopics.slice(0, 3);
    if (sourceItems.length === 0) return;

    try {
      const createPrompt = usePromptStore.getState().createPrompt;
      for (const item of sourceItems) {
        const cleanTitle = item.slice(0, 60);
        await createPrompt({
          title: `Study Drill: ${cleanTitle}`,
          description: `Seeded directly from ${session?.role || 'Practice'} interview report (0 AI tokens)`,
          template: `Coach me on this gap from my practice interview: "${item}".\n\nTarget level: {{level}}\nGive a concise explanation, one realistic follow-up question, and a rubric checklist to verify my answer.`,
          tags: ['interview-prep', session?.interviewType || 'role_qa'],
        });
      }
      toast.success('Study templates saved to Prompt Vault!');
      navigate(ROUTES.PROMPTS);
    } catch {
      toast.error('Failed to create study prompts');
    }
  };

  const isIncomplete = Boolean(
    scorecard?.isIncomplete ||
      scorecard?.rating === 'Incomplete' ||
      session?.status === 'incomplete',
  );

  return (
    <div className={styles.scorecardContainer}>
      <Card className={styles.heroCard} padding="lg">
        <div className={styles.heroTop}>
          <div className={styles.roleHeader}>
            <div className={styles.badgeRow}>
              <Badge tone={isIncomplete ? 'warning' : 'accent'}>
                {isIncomplete ? 'INCOMPLETE SESSION' : 'PRACTICE READINESS REPORT'}
              </Badge>
              {scorecard.mode && (
                <Badge tone="neutral" className={styles.difficultyBadge}>
                  {scorecard.mode}
                </Badge>
              )}
              {confidence && !isIncomplete && (
                <Badge tone={confidence === 'high' ? 'success' : confidence === 'medium' ? 'accent' : 'warning'}>
                  {confidence} confidence
                </Badge>
              )}
              {levelReached && !isIncomplete && (
                <Badge tone="neutral">{levelReached}</Badge>
              )}
            </div>
            <h1 className={styles.sessionTitle}>{session?.role}</h1>
            <p className={styles.sessionTopic}>{session?.topic}</p>
          </div>

          {!isIncomplete ? (
            <div className={styles.scoreBadgeBox}>
              <div className={cn(styles.scoreCircle, getScoreColorClass(overallScore))}>
                <span className={styles.scoreNum}>{overallScore}</span>
                <span className={styles.scoreTotal}>/100</span>
              </div>
              <Badge tone={getScoreTone(overallScore)} className={styles.ratingBadge}>
                <Award size={14} />
                {shownLabel}
              </Badge>
            </div>
          ) : (
            <div className={styles.scoreBadgeBox}>
              <Badge tone="warning" className={styles.ratingBadge}>
                <AlertTriangle size={14} />
                Incomplete
              </Badge>
            </div>
          )}
        </div>

        {/* Independence & Fix-This-First Strip (v2) */}
        {isV2 && !isIncomplete && (independence || fixFirst) && (
          <div className={styles.v2MetaStrip}>
            {independence && (
              <div className={styles.independencePill}>
                <ShieldCheck size={14} />
                <span>
                  Independence: <strong>{independence.score}%</strong> ({independence.label})
                </span>
                <span className={styles.hintCounts}>
                  {independence.hintsUsedCount || 0} hints · {independence.nudgesUsedCount || 0} nudges
                </span>
              </div>
            )}
            {fixFirst && (
              <div className={styles.fixFirstBox}>
                <strong>Fix this first:</strong> {fixFirst}
              </div>
            )}
          </div>
        )}

        <div className={styles.actionToolbar}>
          <div className={styles.leftActions}>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleViewInLibrary}
              leftIcon={<Bookmark size={15} />}
            >
              View in Library
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleCopyReport}
              leftIcon={hasCopied ? <Check size={15} /> : <Copy size={15} />}
            >
              {hasCopied ? 'Copied' : 'Copy Report'}
            </Button>
            {(improvements.length > 0 || recommendedTopics.length > 0) && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleGenerateStudyPrompts}
                leftIcon={<Sparkles size={15} />}
                title="Seed Prompt Vault drills from missed keypoints (0 AI tokens)"
              >
                Save Study Prompts
              </Button>
            )}
          </div>

          <div className={styles.rightActions}>
            <Button variant="ghost" size="sm" onClick={onReset} leftIcon={<ArrowLeft size={15} />}>
              Setup
            </Button>
            <Button variant="primary" size="sm" onClick={onReset} leftIcon={<Plus size={15} />}>
              Practice Again
            </Button>
          </div>
        </div>
      </Card>

      {isIncomplete ? (
        <Card className={styles.incompleteCard} padding="lg">
          <div className={styles.incompleteHeader}>
            <div className={styles.incompleteIconWrap}>
              <AlertTriangle size={18} />
            </div>
            <div>
              <h2 className={styles.incompleteTitle}>Incomplete Session</h2>
              <p className={styles.incompleteSubtitle}>
                Complete at least 60% of core questions to generate a readiness score.
              </p>
            </div>
          </div>
          {summary && <p className={styles.summaryText}>{summary}</p>}
        </Card>
      ) : (
        <>
          <div className={styles.metricsGrid}>
            <Card className={styles.sectionCard} padding="lg">
              <h3 className={styles.sectionTitle}>
                <Target size={16} />
                Rubric Breakdown
              </h3>

              <div className={styles.categoriesList}>
                {dimensionEntries.map((cat) => (
                  <div key={cat.key} className={styles.catItem}>
                    <div className={styles.catHeader}>
                      <span className={styles.catLabel}>
                        {cat.label}
                        {typeof cat.weight === 'number' && (
                          <span className={styles.dimWeight}> ({Math.round(cat.weight * 100)}%)</span>
                        )}
                      </span>
                      <span className={cn(styles.catScore, getScoreTextClass(cat.score))}>
                        {cat.score}%
                      </span>
                    </div>
                    <div className={styles.progressBarBg}>
                      <div
                        className={cn(styles.progressBarFill, getScoreFillClass(cat.score))}
                        style={{ width: `${Math.min(100, Math.max(0, cat.score))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className={styles.sectionCard} padding="lg">
              <h3 className={styles.sectionTitle}>
                <Lightbulb size={16} />
                Assessment Summary
              </h3>
              <p className={styles.summaryText}>{summary}</p>
              {recommendedTopics.length > 0 && (
                <div className={styles.recommendedBox}>
                  <span className={styles.recommendedTitle}>Focus Competencies</span>
                  <div className={styles.topicTags}>
                    {recommendedTopics.map((topic, i) => (
                      <Badge key={i} tone="neutral">
                        {topic}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </div>

          <div className={styles.feedbackGrid}>
            <Card className={styles.feedbackCard} padding="lg">
              <div className={styles.feedbackHeader}>
                <CheckCircle2 size={18} className={styles.successIcon} />
                <h4 className={styles.feedbackTitle}>Verified Strengths</h4>
              </div>
              {strengths.length > 0 ? (
                <ul className={styles.feedbackList}>
                  {strengths.map((item, idx) => (
                    <li key={idx} className={styles.feedbackItem}>
                      <span className={styles.bulletCheck}>✓</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.emptyFeedbackText}>
                  No specific strengths recorded for this session.
                </p>
              )}
            </Card>

            <Card className={styles.feedbackCard} padding="lg">
              <div className={styles.feedbackHeader}>
                <AlertTriangle size={18} className={styles.warningIcon} />
                <h4 className={styles.feedbackTitle}>Missed Checkpoints</h4>
              </div>
              {improvements.length > 0 ? (
                <ul className={styles.feedbackList}>
                  {improvements.map((item, idx) => (
                    <li key={idx} className={styles.feedbackItem}>
                      <span className={styles.bulletWarning}>!</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.emptyFeedbackText}>
                  No missed checkpoints recorded for this session.
                </p>
              )}
            </Card>
          </div>

          {/* Per-Question Breakdown Accordion (v2) */}
          {perQuestion.length > 0 && (
            <Card className={styles.sectionCard} padding="lg">
              <h3 className={styles.sectionTitle}>Question-by-Question Evidence</h3>
              <div className={styles.perQuestionList}>
                {perQuestion.map((q) => {
                  const isOpen = openQuestionId === q.qId;
                  return (
                    <div key={q.qId} className={styles.pqItem}>
                      <button
                        type="button"
                        className={styles.pqHeader}
                        onClick={() => setOpenQuestionId(isOpen ? null : q.qId)}
                      >
                        <div className={styles.pqTitleWrap}>
                          <Badge tone="neutral">{q.phase}</Badge>
                          <span className={styles.pqSpoken}>{q.spoken}</span>
                        </div>
                        <div className={styles.pqRight}>
                          {q.score !== null && q.score !== undefined ? (
                            <Badge tone={getScoreTone(q.score)}>{q.score}%</Badge>
                          ) : (
                            <Badge tone="neutral">{q.outcome}</Badge>
                          )}
                          {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        </div>
                      </button>

                      {isOpen && (
                        <div className={styles.pqBody}>
                          {q.candidateAnswer && (
                            <div className={styles.pqBlock}>
                              <strong>Your answer</strong>
                              <p>{q.candidateAnswer}</p>
                            </div>
                          )}

                          {q.runResult?.ran && (
                            <div className={styles.pqBlock}>
                              <strong>Self-run sandbox tests:</strong>{' '}
                              {q.runResult.passed}/{q.runResult.total} passed ({q.runResult.durationMs}ms)
                            </div>
                          )}

                          <div className={styles.pqBlock}>
                            <strong>Rubric Checkpoints</strong>
                            <ul className={styles.kpList}>
                              {(q.keypoints || []).map((kp) => (
                                <li key={kp.id} className={styles.kpRow}>
                                  <Badge
                                    tone={
                                      kp.mark === 'met'
                                        ? 'success'
                                        : kp.mark === 'partial'
                                          ? 'warning'
                                          : 'danger'
                                    }
                                  >
                                    {kp.mark}
                                  </Badge>
                                  <div>
                                    <span>{kp.text}</span>
                                    {kp.quote && (
                                      <blockquote className={styles.quoteBlock}>“{kp.quote}”</blockquote>
                                    )}
                                  </div>
                                </li>
                              ))}
                            </ul>
                          </div>

                          {q.modelAnswer && (
                            <div className={styles.pqBlock}>
                              <strong>Model Answer</strong>
                              <p>{q.modelAnswer}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

Scorecard.propTypes = {
  session: PropTypes.object,
  scorecard: PropTypes.object,
  onReset: PropTypes.func.isRequired,
};
