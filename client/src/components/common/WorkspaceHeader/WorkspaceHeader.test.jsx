import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WorkspaceHeader } from './WorkspaceHeader';

vi.mock('@/store/uiStore', () => ({
  useUiStore: (selector) => selector({ setDrawerOpen: vi.fn() }),
}));

describe('WorkspaceHeader', () => {
  const tabs = [
    { id: 'all', label: 'All', count: 5 },
    { id: 'notes_docs', label: 'Notes & Docs', count: 0 },
    { id: 'images', label: 'Images', count: 4 },
    { id: 'prompts', label: 'Prompts' },
  ];

  it('renders title, subtitle, primary action, tabs, and hides zero/undefined counts', () => {
    render(
      <WorkspaceHeader
        titleText="Library"
        subtitle="Manage your assets"
        primaryAction={<button type="button">Add</button>}
        tabs={tabs}
        activeTab="all"
        onTabChange={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Library' })).toBeInTheDocument();
    expect(screen.getByText('Manage your assets')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /All/i })).toHaveTextContent('5');
    expect(screen.getByRole('tab', { name: /Images/i })).toHaveTextContent('4');
    expect(screen.getByRole('tab', { name: /Notes & Docs/i })).not.toHaveTextContent('0');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('supports arrow-key, Home, and End keyboard navigation across tabs', () => {
    const onTabChange = vi.fn();
    render(
      <WorkspaceHeader tabs={tabs} activeTab="all" onTabChange={onTabChange} />,
    );

    const allTab = screen.getByRole('tab', { name: /All/i });
    fireEvent.keyDown(allTab, { key: 'ArrowRight' });
    expect(onTabChange).toHaveBeenCalledWith('notes_docs');

    fireEvent.keyDown(allTab, { key: 'ArrowLeft' });
    expect(onTabChange).toHaveBeenCalledWith('prompts');

    fireEvent.keyDown(allTab, { key: 'End' });
    expect(onTabChange).toHaveBeenCalledWith('prompts');

    fireEvent.keyDown(screen.getByRole('tab', { name: /Prompts/i }), { key: 'Home' });
    expect(onTabChange).toHaveBeenCalledWith('all');
  });

  it('renders a clickable clear button when search has a value', () => {
    const onSearchChange = vi.fn();
    const onSearchClear = vi.fn();
    render(
      <WorkspaceHeader
        search="peacock"
        onSearchChange={onSearchChange}
        onSearchClear={onSearchClear}
        searchPlaceholder="Search library..."
      />,
    );

    const clearBtn = screen.getByRole('button', { name: 'Clear search' });
    fireEvent.click(clearBtn);
    expect(onSearchClear).toHaveBeenCalledTimes(1);
  });
});
