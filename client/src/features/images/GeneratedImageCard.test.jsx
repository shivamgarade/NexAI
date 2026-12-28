import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { GeneratedImageCard } from './GeneratedImageCard';

describe('GeneratedImageCard', () => {
  const landscapeImage = {
    _id: 'img-1',
    prompt: 'A peacock in a forest',
    url: 'https://example.com/peacock.jpg',
    aspectRatio: '16:9',
    width: 1280,
    height: 720,
    mimeType: 'image/jpeg',
  };

  it('preserves image aspect ratio by default (inline chat mode)', () => {
    render(
      <MemoryRouter>
        <GeneratedImageCard image={landscapeImage} />
      </MemoryRouter>,
    );

    const frame = screen.getByRole('button', { name: /Open image: A peacock in a forest/i });
    expect(frame.style.aspectRatio).toBe('16 / 9');
    expect(frame.className).not.toMatch(/squareFrame/);
  });

  it('renders a uniform square box in square mode and opens lightbox on click', () => {
    const onExpand = vi.fn();
    render(
      <MemoryRouter>
        <GeneratedImageCard image={landscapeImage} square onExpand={onExpand} />
      </MemoryRouter>,
    );

    const frame = screen.getByRole('button', { name: /Open image: A peacock in a forest/i });
    expect(frame.style.aspectRatio).toBe('');
    expect(frame.className).toMatch(/squareFrame/);

    fireEvent.click(frame);
    expect(onExpand).toHaveBeenCalledWith(
      expect.objectContaining({
        src: 'https://example.com/peacock.jpg',
        name: 'A peacock in a forest',
        type: 'image',
      }),
    );
  });
});
