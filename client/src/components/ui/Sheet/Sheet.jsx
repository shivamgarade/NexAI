import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import PropTypes from 'prop-types';
import { X } from 'lucide-react';
import { useSwipeClose } from '@/hooks/useSwipeClose';
import { cn } from '@/lib/utils/cn';
import styles from './Sheet.module.scss';

/**
 * Top-layer native <dialog> sheet/drawer primitive.
 * Escapes parent transform/backdrop-filter stacking contexts and provides
 * native focus handling, focus restore, Esc, Android Back, and swipe-to-close.
 */
export function Sheet({ open, ...props }) {
  if (!open || typeof document === 'undefined') return null;
  return createPortal(<SheetDialog {...props} />, document.body);
}

function SheetDialog({ onClose, title, side = 'bottom', hideHeader = false, className, bodyClassName, children }) {
  const ref = useRef(null);
  const swipe = useSwipeClose(ref, side, onClose);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return undefined;

    if (typeof dialog.showModal === 'function' && !dialog.open) {
      dialog.showModal();
    } else if (!dialog.open) {
      dialog.setAttribute('open', '');
    }

    return () => {
      if (typeof dialog.close === 'function' && dialog.open) {
        dialog.close();
      }
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={cn(styles.sheet, styles[side], className)}
      aria-label={title || 'Dialog'}
      onClose={(e) => {
        if (!e.currentTarget.open) onClose?.();
      }}
      onClick={(e) => {
        // React still bubbles events across portals; keep clicks from closing parents
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          onClose?.();
        }
      }}
      {...(side === 'left' ? swipe : {})}
    >
      {!hideHeader && (
        <header className={styles.header} {...(side === 'bottom' ? swipe : {})}>
          {side === 'bottom' && <span className={styles.handle} aria-hidden="true" />}
          <div className={styles.headerRow}>
            <h2 className={styles.title}>{title}</h2>
            <button
              type="button"
              className={styles.closeBtn}
              onClick={onClose}
              aria-label="Close"
            >
              <X size={20} />
            </button>
          </div>
        </header>
      )}
      <div className={cn(styles.body, bodyClassName)}>{children}</div>
    </dialog>
  );
}

Sheet.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  title: PropTypes.string,
  side: PropTypes.oneOf(['bottom', 'left']),
  hideHeader: PropTypes.bool,
  className: PropTypes.string,
  bodyClassName: PropTypes.string,
  children: PropTypes.node,
};

SheetDialog.propTypes = {
  onClose: PropTypes.func.isRequired,
  title: PropTypes.string,
  side: PropTypes.oneOf(['bottom', 'left']),
  hideHeader: PropTypes.bool,
  className: PropTypes.string,
  bodyClassName: PropTypes.string,
  children: PropTypes.node,
};
