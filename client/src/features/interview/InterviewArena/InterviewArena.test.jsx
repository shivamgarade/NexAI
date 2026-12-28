import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { InterviewArena } from './InterviewArena';

describe('InterviewArena Conditional Code Editor & Submit Validation', () => {
  const baseSession = {
    _id: 'sess-123',
    role: 'Full-Stack Engineer',
    difficulty: 'mid',
    topic: 'System Architecture',
    currentQuestionNumber: 1,
  };

  const baseProps = {
    session: baseSession,
    onSendResponse: vi.fn(),
    onConclude: vi.fn(),
    setIsListening: vi.fn(),
    onSpeakText: vi.fn(),
    onToggleTts: vi.fn(),
  };

  it('hides code editor for conceptual questions and shows Add code snippet link', () => {
    render(
      <InterviewArena
        {...baseProps}
        messages={[
          {
            role: 'assistant',
            content: 'How do you design idempotent REST APIs?',
            requiresCode: false,
            suggestedLanguage: null,
            starterCode: null,
          },
        ]}
      />,
    );

    expect(screen.queryByRole('textbox', { name: /code editor/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Code Solution/i })).not.toBeInTheDocument();
    const addLink = screen.getByRole('button', { name: /Add code snippet/i });
    expect(addLink).toBeInTheDocument();

    const submitBtn = screen.getByRole('button', { name: /Submit Answer/i });
    expect(submitBtn).toBeDisabled();

    fireEvent.click(addLink);
    expect(screen.getByRole('textbox', { name: /code editor/i })).toBeInTheDocument();
    // Untouched boilerplate must still keep Submit disabled
    expect(screen.getByRole('button', { name: /Submit Solution/i })).toBeDisabled();
  });

  it('shows tailored starterCode for coding questions and keeps Submit disabled until edited', () => {
    const customStarter = `/**\n * Return indices of two numbers summing to target.\n */\nfunction twoSum(nums, target) {\n  // Implement O(n) lookup\n}`;
    render(
      <InterviewArena
        {...baseProps}
        messages={[
          {
            role: 'assistant',
            content: 'Implement twoSum in O(n) time.<interview_meta>{"requiresCode":true}</interview_meta>',
            requiresCode: true,
            suggestedLanguage: 'javascript',
            starterCode: customStarter,
          },
        ]}
      />,
    );

    // Metadata tag is stripped from displayed question prose
    expect(screen.getByText(/Implement twoSum in O\(n\) time\./i)).toBeInTheDocument();
    expect(screen.queryByText(/interview_meta/i)).not.toBeInTheDocument();

    const editor = screen.getByRole('textbox', { name: /code editor/i });
    expect(editor).toHaveValue(customStarter);

    const submitBtn = screen.getByRole('button', { name: /Submit Solution/i });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(editor, {
      target: { value: 'function twoSum(nums, target) { return [0, 1]; }' },
    });
    expect(submitBtn).toBeEnabled();
  });

  it('uses conservative fallback heuristic for older sessions missing requiresCode', () => {
    const { rerender } = render(
      <InterviewArena
        {...baseProps}
        messages={[
          {
            role: 'assistant',
            content: 'Walk me through database normalization trade-offs in PostgreSQL.',
          },
        ]}
      />,
    );
    expect(screen.queryByRole('textbox', { name: /code editor/i })).not.toBeInTheDocument();

    rerender(
      <InterviewArena
        {...baseProps}
        messages={[
          {
            role: 'assistant',
            content: 'Walk me through database normalization trade-offs in PostgreSQL.',
          },
          {
            role: 'user',
            content: '3NF reduces redundancy while denormalization improves read latency.',
          },
          {
            role: 'assistant',
            content: 'Write a SQL query to rank the top 3 orders per customer.',
          },
        ]}
      />,
    );
    expect(screen.getByRole('textbox', { name: /code editor/i })).toBeInTheDocument();
  });

  it('renders mobile menu trigger when onOpenMenu is provided and uses ConfirmDialog for Conclude', () => {
    const onOpenMenu = vi.fn();
    const onConclude = vi.fn();
    render(
      <InterviewArena
        {...baseProps}
        onOpenMenu={onOpenMenu}
        onConclude={onConclude}
        messages={[
          {
            role: 'assistant',
            content: 'Explain event delegation.',
            requiresCode: false,
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Open menu/i }));
    expect(onOpenMenu).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /^Conclude$/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Conclude Technical Interview?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Conclude & Grade/i }));
    expect(onConclude).toHaveBeenCalledTimes(1);
  });
});
