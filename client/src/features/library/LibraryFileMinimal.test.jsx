import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LibraryCard } from './LibraryCard';
import { ItemDetailModal } from './ItemDetailModal';
import { useLibraryStore } from '@/store/libraryStore';

vi.mock('@/components/ui/Toast', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

describe('Minimal File & Media UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders image files as minimal tiles with 3-dot menu and no text/badge clutter', () => {
    const onCardClick = vi.fn();
    const onDelete = vi.fn();
    const item = {
      _id: 'img-1',
      type: 'file',
      title: '078c26a053ce5ba4',
      fileName: '078c26a053ce5ba4.jpg',
      mimeType: 'image/jpeg',
      size: 34304,
      url: 'https://example.com/photo.jpg',
      content: '[Image Asset: 078c26a053ce5ba4.jpg (33.5 KB)]',
      createdAt: new Date().toISOString(),
    };

    render(
      <MemoryRouter>
        <LibraryCard item={item} onCardClick={onCardClick} onDelete={onDelete} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('img', { name: item.title })).toBeInTheDocument();
    expect(screen.queryByText(/Image Asset/i)).not.toBeInTheDocument();
    expect(screen.queryByText(item.title)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /file options/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /delete/i }));
    expect(onDelete).toHaveBeenCalledWith(item);
  });

  it('renders non-image files cleanly with extension and size only', () => {
    const item = {
      _id: 'pdf-1',
      type: 'file',
      title: 'Architecture Spec',
      fileName: 'spec.pdf',
      mimeType: 'application/pdf',
      size: 204800,
      url: 'https://example.com/spec.pdf',
      content: '[PDF Document: spec.pdf (200.0 KB)]',
      createdAt: new Date().toISOString(),
    };

    render(
      <MemoryRouter>
        <LibraryCard item={item} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Architecture Spec')).toBeInTheDocument();
    expect(screen.getByText(/PDF · 200/)).toBeInTheDocument();
    expect(screen.queryByText(/PDF Document/i)).not.toBeInTheDocument();
  });

  it('renders minimal ItemDetailModal for files without metadata duplication or placeholder text', () => {
    useLibraryStore.setState({
      isViewItemModalOpen: true,
      viewingItem: {
        _id: 'file-1',
        type: 'file',
        title: 'Wallpaper',
        fileName: 'wallpaper.jpg',
        mimeType: 'image/jpeg',
        size: 34304,
        url: 'https://example.com/wallpaper.jpg',
        content: '[Image Asset: wallpaper.jpg (33.5 KB)]',
        tags: ['file', 'upload'],
      },
      isUpdating: false,
      isExportingPdf: false,
    });

    render(
      <MemoryRouter>
        <ItemDetailModal />
      </MemoryRouter>,
    );

    expect(screen.getByText('Wallpaper')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Wallpaper' })).toBeInTheDocument();
    expect(screen.queryByText(/File Metadata/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/File Asset/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Download Original File/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Image Asset:/i)).not.toBeInTheDocument();
    expect(screen.getAllByTitle('Download')).toHaveLength(1);
  });
});
