import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SettingsModal } from './SettingsModal';
import { useUiStore } from '@/store/uiStore';
import { useAuthStore } from '@/store/authStore';
import { useChatStore } from '@/store/chatStore';
import { useWalletStore } from '@/store/walletStore';
import { useImageStore } from '@/store/imageStore';

const mockUpdateSettings = vi.fn().mockResolvedValue({ success: true });
const mockUpdateProfile = vi.fn().mockResolvedValue({ success: true });
const mockLogout = vi.fn().mockResolvedValue(undefined);
const mockFetchWallet = vi.fn();
const mockFetchImageStatus = vi.fn();

vi.mock('@/hooks/useTheme', () => ({
  useTheme: () => ({ isDark: true, toggleTheme: vi.fn() }),
}));

vi.mock('@/hooks/usePWAInstall', () => ({
  usePWAInstall: () => ({ isInstallable: false, isInstalled: false, promptInstall: vi.fn() }),
}));

describe('SettingsModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    useUiStore.setState({
      isSettingsModalOpen: true,
      settingsModalTab: 'general',
      palette: 'pine',
    });

    useAuthStore.setState({
      user: {
        name: 'Shivam',
        email: 'shivam@example.com',
        role: 'user',
        wallet: { tier: 'free', creditsRemaining: 120, totalTokensConsumed: 5400 },
        settings: {
          theme: 'dark',
          palette: 'pine',
          defaultModel: 'flash',
          webSearchDefaultOn: true,
          thinkingLevel: 'dynamic',
          toolExecutionMode: 'auto',
          smartTokenOptimization: true,
          maxContextTurns: 20,
          personalization: {
            customInstructions: '',
            responseTone: 'default',
            aiMemoryEnabled: true,
          },
        },
      },
      updateProfile: mockUpdateProfile,
      updateSettings: mockUpdateSettings,
      logout: mockLogout,
    });

    useChatStore.setState({
      thinkingLevel: 'dynamic',
      setThinkingLevel: vi.fn(),
      isSimulation: false,
      toggleSimulation: vi.fn(),
    });

    useWalletStore.setState({
      wallet: { creditsRemaining: 120, totalTokensConsumed: 5400 },
      governance: {
        billingEnforcementMode: 'quota_free',
        dailyGeminiQuotaLimit: 1500,
        dailyRequestsRemaining: 1450,
      },
      fetchWallet: mockFetchWallet,
    });

    useImageStore.setState({
      status: { providers: [] },
      isLoadingStatus: false,
      fetchStatus: mockFetchImageStatus,
    });
  });

  const renderModal = () =>
    render(
      <MemoryRouter>
        <SettingsModal />
      </MemoryRouter>,
    );

  it('renders General tab cleanly without duplicating Thinking depth', () => {
    renderModal();

    expect(screen.getByText('Default model')).toBeInTheDocument();
    expect(screen.getByText('Web search grounding')).toBeInTheDocument();
    expect(screen.getByText('Simulation sandbox mode')).toBeInTheDocument();
    expect(screen.queryByText('Thinking depth')).not.toBeInTheDocument();
  });

  it('keeps Appearance custom colors and Advanced collapsed by default', () => {
    useUiStore.setState({ settingsModalTab: 'appearance' });
    renderModal();

    // Only one Appearance heading (panel header, no duplicate body header)
    expect(screen.getAllByRole('heading', { name: 'Appearance' })).toHaveLength(1);

    const customColorsBtn = screen.getByRole('button', { name: /custom theme colors/i });
    const advancedBtn = screen.getByRole('button', { name: /advanced/i });

    expect(customColorsBtn).toHaveAttribute('aria-expanded', 'false');
    expect(advancedBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(advancedBtn);
    expect(advancedBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Conversation width')).toBeInTheDocument();
  });

  it('sends valid confirm enum value for tool execution policy in AI Engine tab', () => {
    useUiStore.setState({ settingsModalTab: 'ai_engine' });
    renderModal();

    const policySelect = screen.getByLabelText(/tool execution policy/i);
    fireEvent.change(policySelect, { target: { value: 'confirm' } });

    expect(mockUpdateSettings).toHaveBeenCalledWith({ toolExecutionMode: 'confirm' });
  });

  it('keeps Image quota collapsed by default inside Wallet & Quota tab', () => {
    useUiStore.setState({ settingsModalTab: 'wallet' });
    renderModal();

    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByText('Quota-Free')).toBeInTheDocument();
    expect(mockFetchImageStatus).not.toHaveBeenCalled();

    const imageQuotaBtn = screen.getByRole('button', {
      name: /image generation providers & quota/i,
    });
    expect(imageQuotaBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(imageQuotaBtn);
    expect(mockFetchImageStatus).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Cloudflare Workers AI')).toBeInTheDocument();
  });

  it('renders Sign out button icon and tier badge in Profile & Account tab', () => {
    useUiStore.setState({ settingsModalTab: 'profile' });
    renderModal();

    expect(screen.getByText('Free')).toBeInTheDocument();
    const signOutBtn = screen.getByRole('button', { name: /sign out/i });
    expect(signOutBtn.querySelector('svg')).not.toBeNull();
  });

  it('allows updating the profile display name in Profile & Account tab', async () => {
    useUiStore.setState({ settingsModalTab: 'profile' });
    renderModal();

    const nameInput = screen.getByLabelText(/display name/i);
    const saveBtn = screen.getByRole('button', { name: /^save$/i });
    expect(saveBtn).toBeDisabled();

    fireEvent.change(nameInput, { target: { value: 'Shivam Garade' } });
    expect(saveBtn).toBeEnabled();
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(mockUpdateProfile).toHaveBeenCalledWith({ name: 'Shivam Garade' });
    });
  });
});
