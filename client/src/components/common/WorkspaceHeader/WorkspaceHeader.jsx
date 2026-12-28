import { useRef, useState, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import { Menu, Search, X } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { useUiStore } from '@/store/uiStore';
import { cn } from '@/lib/utils/cn';
import styles from './WorkspaceHeader.module.scss';

/**
 * Standard Higher-Order Workspace Header
 * Three-zone hierarchy designed for clarity, zero clipping, and smooth scrolling:
 * 1. Top row (scrolls away): Mobile menu + Page Title & optional subtitle (left) | Primary CTA (right)
 * 2. Sticky tab row: Full-width underline tabs with keyboard navigation and edge-fade scroll cues
 * 3. Sticky toolbar row (optional): Search bar + action controls + active sub-filter strip
 */
export function WorkspaceHeader({
  titleIcon,
  titleText,
  subtitle,
  primaryAction,
  tabs = [],
  activeTab,
  onTabChange,
  search,
  onSearchChange,
  onSearchClear,
  searchPlaceholder = 'Search...',
  actions,
  subFilters,
  className,
}) {
  const setDrawerOpen = useUiStore((state) => state.setDrawerOpen);
  const tabListRef = useRef(null);
  const tabButtonRefs = useRef([]);
  const [scrollEdges, setScrollEdges] = useState({ left: false, right: false });

  const updateScrollEdges = useCallback(() => {
    const el = tabListRef.current;
    if (!el) return;
    const hasLeft = el.scrollLeft > 2;
    const hasRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setScrollEdges((prev) =>
      prev.left === hasLeft && prev.right === hasRight
        ? prev
        : { left: hasLeft, right: hasRight },
    );
  }, []);

  useEffect(() => {
    updateScrollEdges();
    const el = tabListRef.current;
    if (!el) return;

    const handleScroll = () => updateScrollEdges();
    el.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', updateScrollEdges);

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(updateScrollEdges);
      resizeObserver.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', updateScrollEdges);
      resizeObserver?.disconnect();
    };
  }, [tabs.length, updateScrollEdges]);

  const handleTabKeyDown = (e, index) => {
    if (tabs.length === 0) return;
    let nextIndex = null;
    if (e.key === 'ArrowRight') {
      nextIndex = (index + 1) % tabs.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      const targetTab = tabs[nextIndex];
      const targetBtn = tabButtonRefs.current[nextIndex];
      targetBtn?.focus();
      targetBtn?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      onTabChange?.(targetTab.id);
    }
  };

  const hasToolbar = Boolean(onSearchChange || actions);
  const hasStickyContent = tabs.length > 0 || hasToolbar || Boolean(subFilters);

  return (
    <div className={cn(styles.headerRoot, className)}>
      {/* Zone 1: Page Identity & Primary Action (scrolls away cleanly) */}
      {(titleText || primaryAction) && (
        <div className={styles.titleRow}>
          <div className={styles.titleLeft}>
            <div className={styles.mobileMenuBtn}>
              <IconButton
                icon={<Menu size={18} />}
                label="Open navigation menu"
                size="sm"
                variant="ghost"
                onClick={() => setDrawerOpen(true)}
              />
            </div>

            {titleText && (
              <div className={styles.titleBlock}>
                <div className={styles.headingLine}>
                  {titleIcon && (
                    <span className={styles.titleIconWrap} aria-hidden="true">
                      {titleIcon}
                    </span>
                  )}
                  <h1 className={styles.titleText}>{titleText}</h1>
                </div>
                {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
              </div>
            )}
          </div>

          {primaryAction && <div className={styles.primaryAction}>{primaryAction}</div>}
        </div>
      )}

      {/* Zones 2 & 3: Sticky Navigation Tabs & Utility Toolbar */}
      {hasStickyContent && (
        <header className={styles.stickyZone}>
          {tabs.length > 0 && (
            <div
              className={cn(
                styles.tabsScrollShell,
                scrollEdges.left && styles.fadeLeft,
                scrollEdges.right && styles.fadeRight,
              )}
            >
              <div
                ref={tabListRef}
                className={styles.tabList}
                role="tablist"
                aria-label={titleText ? `${titleText} sections` : 'Workspace sections'}
              >
                {tabs.map((tab, index) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      ref={(el) => {
                        tabButtonRefs.current[index] = el;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      tabIndex={isActive ? 0 : -1}
                      className={cn(styles.tabBtn, isActive && styles.tabActive)}
                      onClick={() => onTabChange?.(tab.id)}
                      onKeyDown={(e) => handleTabKeyDown(e, index)}
                    >
                      {tab.icon && (
                        <span className={styles.tabIcon} aria-hidden="true">
                          {tab.icon}
                        </span>
                      )}
                      <span className={styles.tabLabel}>{tab.label}</span>
                      {typeof tab.count === 'number' && tab.count > 0 && (
                        <span className={styles.tabBadge}>{tab.count}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {hasToolbar && (
            <div className={styles.toolbarRow}>
              {onSearchChange && (
                <div
                  className={cn(
                    styles.searchWrapper,
                    search && onSearchClear && styles.searchHasClear,
                  )}
                >
                  <Input
                    value={search || ''}
                    onChange={onSearchChange}
                    placeholder={searchPlaceholder}
                    size="sm"
                    leftIcon={<Search size={14} />}
                    aria-label={searchPlaceholder}
                  />
                  {search && onSearchClear && (
                    <button
                      type="button"
                      className={styles.clearSearchBtn}
                      onClick={onSearchClear}
                      aria-label="Clear search"
                      title="Clear search"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              )}

              {actions && <div className={styles.actionsGroup}>{actions}</div>}
            </div>
          )}

          {subFilters && <div className={styles.subFilterRow}>{subFilters}</div>}
        </header>
      )}
    </div>
  );
}

WorkspaceHeader.propTypes = {
  titleIcon: PropTypes.node,
  titleText: PropTypes.string,
  subtitle: PropTypes.string,
  primaryAction: PropTypes.node,
  tabs: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      icon: PropTypes.node,
      count: PropTypes.number,
    }),
  ),
  activeTab: PropTypes.string,
  onTabChange: PropTypes.func,
  search: PropTypes.string,
  onSearchChange: PropTypes.func,
  onSearchClear: PropTypes.func,
  searchPlaceholder: PropTypes.string,
  actions: PropTypes.node,
  subFilters: PropTypes.node,
  className: PropTypes.string,
};
