import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import InterviewPage from './InterviewPage';
import { useAuthStore } from '@/store/authStore';
import { useWalletStore } from '@/store/walletStore';
import { useInterviewStore } from '@/store/interviewStore';

describe('InterviewPage Header Quota Alignment', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: {
        email: 'candidate@nexai.local',
        wallet: { creditsRemaining: 0, tier: 'free' },
      },
    });
    useInterviewStore.setState({
      currentSession: null,
      scorecard: null,
      sessions: [],
      fetchSessions: vi.fn(),
    });
  });

  it('shows daily quota instead of 0 credits when billingEnforcementMode is quota_free', () => {
    useWalletStore.setState({
      governance: {
        billingEnforcementMode: 'quota_free',
        dailyGeminiQuotaLimit: 1500,
        dailyRequestsRemaining: 1491,
      },
      fetchWallet: vi.fn(),
    });

    render(
      <MemoryRouter>
        <InterviewPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: /1,491 \/ 1,500/ })).toBeInTheDocument();
    expect(screen.queryByText(/0 credits/i)).not.toBeInTheDocument();
  });

  it('shows credit balance with accurate singular/plural wording in credit_strict mode', () => {
    useAuthStore.setState({
      user: {
        email: 'candidate@nexai.local',
        wallet: { creditsRemaining: 1, tier: 'free' },
      },
    });
    useWalletStore.setState({
      governance: {
        billingEnforcementMode: 'credit_strict',
        dailyGeminiQuotaLimit: 1500,
        dailyRequestsRemaining: 1491,
      },
      fetchWallet: vi.fn(),
    });

    render(
      <MemoryRouter>
        <InterviewPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/1 credit$/)).toBeInTheDocument();
  });

  it('keeps sticky header visible on Scorecard view and hides it during Active Arena', () => {
    useWalletStore.setState({
      governance: {
        billingEnforcementMode: 'quota_free',
        dailyGeminiQuotaLimit: 1500,
        dailyRequestsRemaining: 1491,
      },
      fetchWallet: vi.fn(),
    });

    useInterviewStore.setState({
      currentSession: {
        _id: 'sess-1',
        role: 'Full-Stack Engineer',
        difficulty: 'mid',
        topic: 'React Hooks',
        status: 'incomplete',
      },
      scorecard: {
        isIncomplete: true,
        rating: 'Incomplete',
        overallScore: 0,
        summary: 'Session concluded early.',
      },
    });

    const { rerender } = render(
      <MemoryRouter>
        <InterviewPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Interview Arena')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /1,491 \/ 1,500/ })).toBeInTheDocument();

    act(() => {
      useInterviewStore.setState({
        scorecard: null,
        messages: [
          {
            role: 'assistant',
            content: 'Explain closure scope in JavaScript.',
            requiresCode: false,
          },
        ],
      });
    });

    rerender(
      <MemoryRouter>
        <InterviewPage />
      </MemoryRouter>,
    );

    expect(screen.queryByText('Interview Arena')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open menu/i })).toBeInTheDocument();
  });
});
