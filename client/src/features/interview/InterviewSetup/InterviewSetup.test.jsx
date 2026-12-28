import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { InterviewSetup } from './InterviewSetup';

describe('InterviewSetup Component (v2)', () => {
  const defaultProps = {
    interviewType: 'role_qa',
    mode: 'strict',
    role: 'Full-Stack Engineer',
    difficulty: 'mid',
    topic: 'MERN Stack Architecture & REST/WebSocket APIs',
    selectedModel: 'flash',
    onInterviewTypeChange: vi.fn(),
    onModeChange: vi.fn(),
    onRoleChange: vi.fn(),
    onDifficultyChange: vi.fn(),
    onTopicChange: vi.fn(),
    onModelChange: vi.fn(),
    onStart: vi.fn(),
    isStarting: false,
    sessions: [],
    onSelectSession: vi.fn(),
  };

  it('renders role presets and triggers onRoleChange when clicked', () => {
    render(<InterviewSetup {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: /Frontend React/i }));
    expect(defaultProps.onRoleChange).toHaveBeenCalledWith('Frontend React');
  });

  it('hides seniority selector when MSBTE Capstone Viva is selected', () => {
    const { rerender } = render(<InterviewSetup {...defaultProps} />);
    expect(screen.getByText(/Seniority Level/i)).toBeInTheDocument();

    rerender(<InterviewSetup {...defaultProps} interviewType="capstone_viva" />);
    expect(screen.queryByText(/Seniority Level/i)).not.toBeInTheDocument();
  });

  it('toggles Strict vs Coach mode', () => {
    const onModeChange = vi.fn();
    render(<InterviewSetup {...defaultProps} onModeChange={onModeChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Coach Mode/i }));
    expect(onModeChange).toHaveBeenCalledWith('coach');
  });

  it('triggers onStart for live and simulation CTAs', () => {
    const { rerender } = render(<InterviewSetup {...defaultProps} isSimulation={false} />);
    fireEvent.click(screen.getByRole('button', { name: /Start Practice Interview/i }));
    expect(defaultProps.onStart).toHaveBeenCalledTimes(1);

    rerender(<InterviewSetup {...defaultProps} isSimulation />);
    fireEvent.click(screen.getByRole('button', { name: /Enter Simulation Arena/i }));
    expect(defaultProps.onStart).toHaveBeenCalledTimes(2);
  });

  it('pluralizes session count and shows Retry Grade / displayLabel badges', () => {
    const { rerender } = render(<InterviewSetup {...defaultProps} sessions={[]} />);
    expect(screen.getByText('0 sessions')).toBeInTheDocument();

    rerender(
      <InterviewSetup
        {...defaultProps}
        sessions={[
          {
            _id: 's1',
            role: 'Frontend React',
            difficulty: 'mid',
            topic: 'Hooks',
            status: 'graded',
            scorecard: { overallScore: 84, displayLabel: 'Strong' },
            createdAt: new Date().toISOString(),
          },
        ]}
      />,
    );
    expect(screen.getByText('1 session')).toBeInTheDocument();
    expect(screen.getByText('84 · Strong')).toBeInTheDocument();
  });

  it('renders voice engine options and triggers onVoiceEngineChange', () => {
    const onVoiceEngineChange = vi.fn();
    render(
      <InterviewSetup
        {...defaultProps}
        voiceEngine="edge"
        onVoiceEngineChange={onVoiceEngineChange}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Gemini TTS/i }));
    expect(onVoiceEngineChange).toHaveBeenCalledWith('gemini');
  });
});
