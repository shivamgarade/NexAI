import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { Scorecard } from './Scorecard';

describe('Scorecard Component', () => {
  const baseSession = {
    _id: 'sess-1',
    role: 'Full-Stack Engineer',
    difficulty: 'mid',
    topic: 'React Hooks & State',
    status: 'completed',
  };

  it('renders completed scorecard with score dial, 4 competency bars, and valid badge tones', () => {
    const onReset = vi.fn();
    render(
      <MemoryRouter>
        <Scorecard
          session={baseSession}
          scorecard={{
            overallScore: 88,
            rating: 'Strong Hire',
            categories: {
              technicalAccuracy: 90,
              problemSolving: 85,
              communication: 88,
              systemDesign: 86,
            },
            strengths: ['Clear explanation of closure traps'],
            improvements: ['Cover concurrent rendering edge cases'],
            summary: 'Solid command of React state lifecycle.',
            recommendedTopics: ['useTransition'],
          }}
          onReset={onReset}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('COMPLETED EVALUATION')).toBeInTheDocument();
    expect(screen.getByText('COMPLETED EVALUATION').className).toMatch(/accent/);
    expect(screen.getByText('Strong Hire').className).toMatch(/success/);
    expect(screen.getByText('mid').className).toMatch(/neutral/);
    expect(screen.getByText('88')).toBeInTheDocument();
    expect(screen.getByText('Competency Breakdown')).toBeInTheDocument();
    expect(screen.getByText('Clear explanation of closure traps')).toBeInTheDocument();
    expect(screen.getByText('Cover concurrent rendering edge cases')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Practice New Interview/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('renders compact incomplete summary without four 0% competency bars', () => {
    const onReset = vi.fn();
    render(
      <MemoryRouter>
        <Scorecard
          session={{ ...baseSession, status: 'incomplete' }}
          scorecard={{
            isIncomplete: true,
            rating: 'Incomplete',
            overallScore: 0,
            categories: {
              technicalAccuracy: 0,
              problemSolving: 0,
              communication: 0,
              systemDesign: 0,
            },
            summary: 'This session was concluded early with only 0 substantive response(s).',
            recommendedTopics: ['React Hooks'],
          }}
          onReset={onReset}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('INCOMPLETE SESSION')).toBeInTheDocument();
    expect(screen.getByText('INCOMPLETE SESSION').className).toMatch(/warning/);
    expect(screen.getByText('Evaluation Skipped — Incomplete Session')).toBeInTheDocument();
    expect(screen.queryByText('Competency Breakdown')).not.toBeInTheDocument();
    expect(screen.queryByText('Key Demonstrated Strengths')).not.toBeInTheDocument();
    expect(
      screen.getByText('This session was concluded early with only 0 substantive response(s).'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Start a Full Interview/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('renders empty feedback fallback text when completed session has no strengths or improvements', () => {
    render(
      <MemoryRouter>
        <Scorecard
          session={baseSession}
          scorecard={{
            overallScore: 72,
            rating: 'Hire',
            categories: {
              technicalAccuracy: 70,
              problemSolving: 75,
              communication: 72,
              systemDesign: 71,
            },
            strengths: [],
            improvements: [],
            summary: 'Good overall session.',
            recommendedTopics: [],
          }}
          onReset={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText('No specific strengths recorded for this session.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('No improvement areas recorded for this session.'),
    ).toBeInTheDocument();
  });
});
