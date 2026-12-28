import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { Scorecard } from './Scorecard';

describe('Scorecard Component (v1 + v2)', () => {
  const baseSession = {
    _id: 'sess-1',
    role: 'Full-Stack Engineer',
    difficulty: 'mid',
    topic: 'React Hooks & State',
    status: 'graded',
  };

  it('renders Report v2 with displayLabel, confidence, independence, fixFirst, and per-question accordion', () => {
    const onReset = vi.fn();
    render(
      <MemoryRouter>
        <Scorecard
          session={baseSession}
          scorecard={{
            reportVersion: 2,
            mode: 'strict',
            overallScore: 82,
            rating: 'Strong Hire',
            displayLabel: 'Strong',
            confidence: 'high',
            levelReached: 'Applied (L2)',
            independence: { score: 90, label: 'Independent', hintsUsedCount: 1, nudgesUsedCount: 0 },
            fixFirst: 'Handle AbortController cleanup',
            dimensions: {
              knowledge: { key: 'knowledge', label: 'Technical Knowledge', weight: 0.45, score: 85 },
              problemSolving: { key: 'problemSolving', label: 'Problem Solving', weight: 0.3, score: 80 },
            },
            strengths: ['Identified stale reference ("new object every render")'],
            improvements: ['Add AbortController cleanup'],
            summary: 'Solid command of React hooks.',
            recommendedTopics: ['react.effects'],
            perQuestion: [
              {
                qId: 'q1',
                phase: 'applied',
                spoken: 'Why does useEffect loop infinitely?',
                outcome: 'answered',
                score: 80,
                candidateAnswer: 'It creates a new object every render.',
                keypoints: [
                  { id: 'k1', mark: 'met', text: 'New object ref each render', quote: 'new object every render' },
                ],
                modelAnswer: 'Move options inside useEffect.',
              },
            ],
          }}
          onReset={onReset}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('PRACTICE READINESS REPORT')).toBeInTheDocument();
    expect(screen.getByText('Strong')).toBeInTheDocument();
    expect(screen.getByText(/Independence:/i)).toBeInTheDocument();
    expect(screen.getByText(/Fix this first:/i)).toBeInTheDocument();
    expect(screen.getByText('Rubric Breakdown')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Why does useEffect loop infinitely?'));
    expect(screen.getByText('Move options inside useEffect.')).toBeInTheDocument();
  });

  it('renders legacy v1 scorecard backward-compatibly', () => {
    render(
      <MemoryRouter>
        <Scorecard
          session={{ ...baseSession, status: 'completed' }}
          scorecard={{
            overallScore: 72,
            rating: 'Hire',
            categories: { technicalAccuracy: 70, problemSolving: 75, communication: 72, systemDesign: 71 },
            strengths: [],
            improvements: [],
            summary: 'Legacy session.',
            recommendedTopics: [],
          }}
          onReset={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Hire')).toBeInTheDocument();
    expect(screen.getByText('No specific strengths recorded for this session.')).toBeInTheDocument();
    expect(screen.getByText('No missed checkpoints recorded for this session.')).toBeInTheDocument();
  });

  it('renders compact incomplete summary cleanly', () => {
    render(
      <MemoryRouter>
        <Scorecard
          session={{ ...baseSession, status: 'incomplete' }}
          scorecard={{
            isIncomplete: true,
            rating: 'Incomplete',
            displayLabel: 'Incomplete',
            overallScore: 0,
            summary: 'Complete at least 60% of core questions.',
          }}
          onReset={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('INCOMPLETE SESSION')).toBeInTheDocument();
    expect(screen.queryByText('Rubric Breakdown')).not.toBeInTheDocument();
    expect(screen.getByText('Complete at least 60% of core questions.')).toBeInTheDocument();
  });
});
