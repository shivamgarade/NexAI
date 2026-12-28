import PropTypes from 'prop-types';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import styles from './ImageGeneratingShimmer.module.scss';

const ASPECT_RATIO_CSS = {
  '1:1': '1 / 1',
  '1:1-fast': '1 / 1',
  '16:9': '16 / 9',
  '9:16': '9 / 16',
  '4:3': '4 / 3',
  '3:4': '3 / 4',
};

export function ImageGeneratingShimmer({ aspectRatio = '1:1', className }) {
  const ratio = ASPECT_RATIO_CSS[aspectRatio] || '1 / 1';

  return (
    <div
      className={cn(styles.shimmerBox, className)}
      style={{ aspectRatio: ratio }}
      role="status"
      aria-live="polite"
      aria-label="Creating image"
    >
      <div className={styles.gradientLayer} aria-hidden="true" />
      <div className={styles.content}>
        <Sparkles size={18} className={styles.icon} />
        <span className={styles.label}>Creating image…</span>
      </div>
    </div>
  );
}

ImageGeneratingShimmer.propTypes = {
  aspectRatio: PropTypes.string,
  className: PropTypes.string,
};
