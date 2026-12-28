import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryManager } from '../MemoryManager';
import { useMemoryStore } from '@/store/memoryStore';
import { useAuthStore } from '@/store/authStore';

vi.mock('@/store/memoryStore');
vi.mock('@/store/authStore');
vi.mock('@/components/ui/Toast', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('MemoryManager Component', () => {
  const mockUpdateSettings = vi.fn().mockResolvedValue({ success: true });
  const mockFetchMemories = vi.fn();
  const mockAddMemory = vi.fn().mockResolvedValue({ _id: '3', fact: 'New fact' });
  const mockUpdateMemory = vi.fn().mockResolvedValue({ _id: '1', fact: 'Updated fact' });
  const mockDeleteMemory = vi.fn().mockResolvedValue(true);
  const mockTogglePin = vi.fn().mockResolvedValue(true);
  const mockClearAll = vi.fn().mockResolvedValue(true);
  const mockConsolidateMemories = vi.fn().mockResolvedValue({ memories: [] });

  const mockMemories = [
    {
      _id: '1',
      fact: "User's name is Rewan",
      category: 'identity',
      pinned: true,
    },
    {
      _id: '2',
      fact: 'Prefers TypeScript and React',
      category: 'preference',
      pinned: false,
      sourceMessage: 'I mostly use TypeScript and React for web apps.',
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();

    useAuthStore.mockReturnValue({
      user: {
        email: 'rewan@example.com',
        settings: {
          personalization: {
            customInstructions: 'Always answer in bullet points',
            responseTone: 'concise',
            aiMemoryEnabled: true,
          },
        },
      },
      updateSettings: mockUpdateSettings,
    });

    useMemoryStore.mockReturnValue({
      memories: mockMemories,
      isLoading: false,
      isSaving: false,
      isConsolidating: false,
      error: null,
      fetchMemories: mockFetchMemories,
      addMemory: mockAddMemory,
      updateMemory: mockUpdateMemory,
      deleteMemory: mockDeleteMemory,
      clearAll: mockClearAll,
      togglePin: mockTogglePin,
      consolidateMemories: mockConsolidateMemories,
    });
  });

  const openBankTab = () => {
    fireEvent.click(screen.getByRole('tab', { name: /memory bank/i }));
  };

  it('renders Personalization tab by default and switches to Memory Bank', () => {
    render(<MemoryManager />);

    expect(screen.getByText('Auto-learn memories')).toBeInTheDocument();
    expect(screen.getByText('Global instructions')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^save$/i })).toBeDisabled();

    openBankTab();

    expect(screen.getByText("User's name is Rewan")).toBeInTheDocument();
    expect(screen.getByText('Prefers TypeScript and React')).toBeInTheDocument();
  });

  it('toggles auto-learn memories switch and updates settings', () => {
    render(<MemoryManager />);

    const switchBtn = screen.getByRole('switch', { name: /toggle autonomous memory learning/i });
    fireEvent.click(switchBtn);

    expect(mockUpdateSettings).toHaveBeenCalledWith({
      personalization: expect.objectContaining({
        aiMemoryEnabled: false,
      }),
    });
  });

  it('enables Save button when global instructions change and persists them', async () => {
    render(<MemoryManager />);

    const textarea = screen.getByLabelText(/global custom instructions/i);
    fireEvent.change(textarea, { target: { value: 'Keep replies concise.' } });

    const saveBtn = screen.getByRole('button', { name: /^save$/i });
    expect(saveBtn).toBeEnabled();
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(mockUpdateSettings).toHaveBeenCalledWith({
        personalization: expect.objectContaining({
          customInstructions: 'Keep replies concise.',
        }),
      });
    });
  });

  it('filters memories by category pill and keyword search', () => {
    render(<MemoryManager />);
    openBankTab();

    fireEvent.click(screen.getByRole('button', { name: 'Identity' }));
    expect(screen.getByText("User's name is Rewan")).toBeInTheDocument();
    expect(screen.queryByText('Prefers TypeScript and React')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.change(screen.getByLabelText(/search memories by keyword/i), {
      target: { value: 'TypeScript' },
    });

    expect(screen.getByText('Prefers TypeScript and React')).toBeInTheDocument();
    expect(screen.queryByText("User's name is Rewan")).not.toBeInTheDocument();
  });

  it('triggers Consolidate with AI from the overflow menu', () => {
    render(<MemoryManager />);
    openBankTab();

    fireEvent.click(screen.getByRole('button', { name: /more memory actions/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /consolidate with ai/i }));

    expect(mockConsolidateMemories).toHaveBeenCalled();
  });

  it('reveals source chat quote on click and keeps default list compact', () => {
    render(<MemoryManager />);
    openBankTab();

    expect(screen.queryByText(/I mostly use TypeScript/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Prefers TypeScript and React'));
    expect(screen.getByText(/I mostly use TypeScript/i)).toBeInTheDocument();
  });

  it('supports inline editing of a memory fact', async () => {
    render(<MemoryManager />);
    openBankTab();

    const editBtns = screen.getAllByTitle('Edit memory');
    fireEvent.click(editBtns[0]);

    const input = screen.getByDisplayValue("User's name is Rewan");
    fireEvent.change(input, { target: { value: "User's name is Alex" } });
    fireEvent.click(screen.getByTitle('Save change'));

    await waitFor(() => {
      expect(mockUpdateMemory).toHaveBeenCalledWith('1', { fact: "User's name is Alex" });
    });
  });

  it('opens ConfirmDialog instead of window.confirm when clearing all memories', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    render(<MemoryManager />);
    openBankTab();

    fireEvent.click(screen.getByRole('button', { name: /more memory actions/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /clear all memories/i }));

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(screen.getByText('Clear all memories?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^clear all$/i }));
    await waitFor(() => {
      expect(mockClearAll).toHaveBeenCalled();
    });
    confirmSpy.mockRestore();
  });

  it('renders error state with Retry button when fetch fails', () => {
    useMemoryStore.mockReturnValue({
      memories: [],
      isLoading: false,
      isSaving: false,
      isConsolidating: false,
      error: 'Network error',
      fetchMemories: mockFetchMemories,
      addMemory: mockAddMemory,
      updateMemory: mockUpdateMemory,
      deleteMemory: mockDeleteMemory,
      clearAll: mockClearAll,
      togglePin: mockTogglePin,
      consolidateMemories: mockConsolidateMemories,
    });

    render(<MemoryManager />);
    openBankTab();

    expect(screen.getByText('Network error')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(mockFetchMemories).toHaveBeenCalledTimes(2);
  });
});
