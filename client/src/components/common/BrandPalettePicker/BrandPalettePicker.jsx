import PropTypes from 'prop-types';
import { Check } from 'lucide-react';
import { BRAND_PALETTES, normalizePaletteId } from '@/constants/palettes';
import { useTheme } from '@/hooks/useTheme';
import { useUiStore } from '@/store/uiStore';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils/cn';
import styles from './BrandPalettePicker.module.scss';

export function BrandPalettePicker({ onSelect, className }) {
  const { isDark } = useTheme();
  const activePaletteId = useUiStore((state) => state.palette);
  const setPalette = useUiStore((state) => state.setPalette);
  const user = useAuthStore((state) => state.user);
  const updateSettings = useAuthStore((state) => state.updateSettings);

  const selectedId = normalizePaletteId(activePaletteId || user?.settings?.palette);

  const handleSelect = async (paletteId) => {
    setPalette(paletteId);
    onSelect?.(paletteId);
    if (user) {
      await updateSettings({ palette: paletteId, customColors: {} });
    }
  };

  return (
    <div
      className={cn(styles.paletteGrid, className)}
      role="radiogroup"
      aria-label="Brand color palette"
    >
      {BRAND_PALETTES.map((palette) => {
        const preview = isDark ? palette.dark : palette.light;
        const isActive = selectedId === palette.id;

        return (
          <button
            key={palette.id}
            type="button"
            role="radio"
            aria-checked={isActive}
            className={cn(styles.paletteCard, isActive && styles.paletteCardActive)}
            onClick={() => handleSelect(palette.id)}
          >
            <span className={styles.swatchGroup} aria-hidden="true">
              <span
                className={styles.swatchDot}
                style={{ backgroundColor: preview.bg }}
              />
              <span
                className={styles.swatchDot}
                style={{ backgroundColor: preview.accent }}
              />
              <span
                className={styles.swatchDot}
                style={{ backgroundColor: preview.accentText }}
              />
            </span>

            <span className={styles.paletteInfo}>
              <span className={styles.paletteHeader}>
                <span className={styles.paletteName}>{palette.name}</span>
                {palette.isDefault && (
                  <span className={styles.defaultTag}>Default</span>
                )}
              </span>
              <span className={styles.paletteTagline}>{palette.tagline}</span>
            </span>

            {isActive && (
              <Check size={15} className={styles.activeCheck} aria-hidden="true" />
            )}
          </button>
        );
      })}
    </div>
  );
}

BrandPalettePicker.propTypes = {
  onSelect: PropTypes.func,
  className: PropTypes.string,
};
