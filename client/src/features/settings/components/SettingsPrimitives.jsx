import { useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronDown, ChevronRight, HelpCircle } from 'lucide-react';
import { Tooltip } from '@/components/ui/Tooltip';
import { cn } from '@/lib/utils/cn';
import styles from './SettingsPrimitives.module.scss';

export function SettingsSection({ title, description, action, className, children }) {
  return (
    <section className={cn(styles.section, className)}>
      {(title || action) && (
        <div className={styles.sectionHeader}>
          <div className={styles.sectionTitleWrap}>
            {title && <h4 className={styles.sectionTitle}>{title}</h4>}
            {description && <p className={styles.sectionDescription}>{description}</p>}
          </div>
          {action && <div className={styles.sectionAction}>{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

SettingsSection.propTypes = {
  title: PropTypes.node,
  description: PropTypes.node,
  action: PropTypes.node,
  className: PropTypes.string,
  children: PropTypes.node,
};

export function SettingsGroup({ className, padded = false, children }) {
  return (
    <div className={cn(styles.group, padded && styles.groupPadded, className)}>
      {children}
    </div>
  );
}

SettingsGroup.propTypes = {
  className: PropTypes.string,
  padded: PropTypes.bool,
  children: PropTypes.node,
};

export function SettingsRow({
  title,
  description,
  tooltip,
  control,
  stacked = false,
  className,
  children,
}) {
  return (
    <div className={cn(styles.row, stacked && styles.rowStacked, className)}>
      <div className={styles.rowMain}>
        <div className={styles.rowText}>
          <span className={styles.rowTitleLine}>
            <span className={styles.rowTitle}>{title}</span>
            {tooltip && (
              <Tooltip content={tooltip} side="top" portal>
                <button
                  type="button"
                  className={styles.infoTrigger}
                  aria-label={`More info about ${typeof title === 'string' ? title : 'setting'}`}
                >
                  <HelpCircle size={13} />
                </button>
              </Tooltip>
            )}
          </span>
          {description && <span className={styles.rowSubtitle}>{description}</span>}
        </div>
        {control && <div className={styles.rowControl}>{control}</div>}
      </div>
      {children}
    </div>
  );
}

SettingsRow.propTypes = {
  title: PropTypes.node.isRequired,
  description: PropTypes.node,
  tooltip: PropTypes.node,
  control: PropTypes.node,
  stacked: PropTypes.bool,
  className: PropTypes.string,
  children: PropTypes.node,
};

export function SettingsAccordion({
  title,
  description,
  badge,
  defaultOpen = false,
  open: controlledOpen,
  onToggle,
  variant = 'section',
  className,
  children,
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : internalOpen;

  const handleToggle = () => {
    const next = !isOpen;
    if (!isControlled) setInternalOpen(next);
    onToggle?.(next);
  };

  return (
    <div
      className={cn(
        variant === 'row' ? styles.accordionRow : styles.accordionSection,
        className,
      )}
    >
      <button
        type="button"
        className={cn(
          variant === 'row' ? styles.accordionRowTrigger : styles.accordionSectionTrigger,
        )}
        onClick={handleToggle}
        aria-expanded={isOpen}
      >
        <span className={styles.accordionChevron} aria-hidden="true">
          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </span>
        <span className={styles.accordionLabelGroup}>
          <span className={styles.accordionTitle}>{title}</span>
          {description && !isOpen && (
            <span className={styles.accordionHint}>{description}</span>
          )}
        </span>
        {badge && <span className={styles.accordionBadge}>{badge}</span>}
      </button>
      {isOpen && (
        <div
          className={cn(
            variant === 'row' ? styles.accordionRowBody : styles.accordionSectionBody,
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}

SettingsAccordion.propTypes = {
  title: PropTypes.node.isRequired,
  description: PropTypes.node,
  badge: PropTypes.node,
  defaultOpen: PropTypes.bool,
  open: PropTypes.bool,
  onToggle: PropTypes.func,
  variant: PropTypes.oneOf(['section', 'row']),
  className: PropTypes.string,
  children: PropTypes.node,
};

export function SettingsSegmentedControl({
  options = [],
  value,
  onChange,
  ariaLabel,
  iconOnly = false,
  className,
}) {
  return (
    <div
      className={cn(styles.segmented, iconOnly && styles.segmentedIconOnly, className)}
      role="radiogroup"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const isActive = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={opt.ariaLabel || opt.title || opt.label}
            title={opt.title}
            className={cn(
              styles.segmentedBtn,
              iconOnly && styles.segmentedIconBtn,
              isActive && styles.segmentedBtnActive,
            )}
            onClick={() => onChange?.(opt.value)}
          >
            {opt.icon || opt.label}
          </button>
        );
      })}
    </div>
  );
}

SettingsSegmentedControl.propTypes = {
  options: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.string.isRequired,
      label: PropTypes.string,
      icon: PropTypes.node,
      title: PropTypes.string,
      ariaLabel: PropTypes.string,
    }),
  ).isRequired,
  value: PropTypes.string,
  onChange: PropTypes.func,
  ariaLabel: PropTypes.string,
  iconOnly: PropTypes.bool,
  className: PropTypes.string,
};
