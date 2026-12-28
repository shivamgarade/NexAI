import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BrandPalettePicker } from './BrandPalettePicker';
import { useUiStore } from '@/store/uiStore';
import { useAuthStore } from '@/store/authStore';

describe('BrandPalettePicker Component', () => {
  const updateSettingsMock = vi.fn().mockResolvedValue({ success: true });

  beforeEach(() => {
    localStorage.clear();
    updateSettingsMock.mockClear();
    useUiStore.setState({ theme: 'dark', palette: 'pine' });
    useAuthStore.setState({
      user: { email: 'test@nexai.local', settings: { theme: 'dark', palette: 'pine' } },
      updateSettings: updateSettingsMock,
    });
  });

  it('renders all 4 brand palettes with Deep Pine selected by default', () => {
    render(<BrandPalettePicker />);

    expect(screen.getByRole('radio', { name: /Deep Pine/i })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: /Warm Brass/i })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('radio', { name: /Mineral Teal/i })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('radio', { name: /Ink & Paper/i })).toHaveAttribute('aria-checked', 'false');
  });

  it('updates document dataset, uiStore, localStorage, and user settings when picking a palette', () => {
    const onSelect = vi.fn();
    render(<BrandPalettePicker onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('radio', { name: /Warm Brass/i }));

    expect(useUiStore.getState().palette).toBe('brass');
    expect(document.documentElement.dataset.palette).toBe('brass');
    expect(localStorage.getItem('nexai_palette')).toBe('brass');
    expect(updateSettingsMock).toHaveBeenCalledWith({ palette: 'brass', customColors: {} });
    expect(onSelect).toHaveBeenCalledWith('brass');
  });
});
