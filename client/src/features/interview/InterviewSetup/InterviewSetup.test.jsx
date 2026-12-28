import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { InterviewSetup } from './InterviewSetup';

describe('InterviewSetup Component', () => {
  const defaultProps = {
    role: 'Full-Stack Engineer',
    difficulty: 'mid',
    topic: 'MERN Stack Architecture & REST/WebSocket APIs',
    selectedModel: 'flash',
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
    const reactBtn = screen.getByRole('button', { name: /Frontend React/i });
    fireEvent.click(reactBtn);
    expect(defaultProps.onRoleChange).toHaveBeenCalledWith('Frontend React');
  });

  it('renders difficulty options and triggers onDifficultyChange', () => {
    render(<InterviewSetup {...defaultProps} />);
    const seniorBtn = screen.getByText(/Senior \/ Lead/i);
    fireEvent.click(seniorBtn.closest('button'));
    expect(defaultProps.onDifficultyChange).toHaveBeenCalledWith('senior');
  });

  it('triggers onStart for live and simulation CTAs with accurate button labels', () => {
    const { rerender } = render(<InterviewSetup {...defaultProps} isSimulation={false} />);
    const liveStartBtn = screen.getByRole('button', {
      name: /Start Technical Interview/i,
    });
    fireEvent.click(liveStartBtn);
    expect(defaultProps.onStart).toHaveBeenCalledTimes(1);

    rerender(<InterviewSetup {...defaultProps} isSimulation />);
    const simStartBtn = screen.getByRole('button', {
      name: /Enter Simulation Arena/i,
    });
    fireEvent.click(simStartBtn);
    expect(defaultProps.onStart).toHaveBeenCalledTimes(2);
  });

  it('pluralizes session count accurately for 0, 1, and multiple sessions', () => {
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
            status: 'completed',
            scorecard: { overallScore: 88 },
            createdAt: new Date().toISOString(),
          },
        ]}
      />,
    );
    expect(screen.getByText('1 session')).toBeInTheDocument();

    rerender(
      <InterviewSetup
        {...defaultProps}
        sessions={[
          {
            _id: 's1',
            role: 'Frontend React',
            difficulty: 'mid',
            topic: 'Hooks',
            status: 'completed',
            scorecard: { overallScore: 88 },
            createdAt: new Date().toISOString(),
          },
          {
            _id: 's2',
            role: 'Node.js Backend',
            difficulty: 'senior',
            topic: 'Event Loop',
            status: 'in_progress',
            createdAt: new Date().toISOString(),
          },
        ]}
      />,
    );
    expect(screen.getByText('2 sessions')).toBeInTheDocument();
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

    const geminiBtn = screen.getByRole('button', { name: /Gemini 3.8 TTS/i });
    fireEvent.click(geminiBtn);
    expect(onVoiceEngineChange).toHaveBeenCalledWith('gemini');
  });
});
