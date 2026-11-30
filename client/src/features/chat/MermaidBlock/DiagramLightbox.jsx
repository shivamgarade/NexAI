import { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import PropTypes from 'prop-types';
import mermaid from 'mermaid';
import {
  Workflow,
  X,
  Copy,
  Check,
  Download,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Hand,
  Loader2,
} from 'lucide-react';
import { toast } from '@/store/uiStore';
import { cn } from '@/lib/utils/cn';
import styles from './DiagramLightbox.module.scss';

/**
 * Extracts natural base dimensions from an SVG string using viewBox or width/height attributes.
 */
function getSvgBaseDimensions(svgString) {
  if (!svgString || typeof svgString !== 'string') return null;
  const vbMatch = svgString.match(/viewBox=["']\s*([-\d.]+)\s+([-\d.]+)\s+([\d.]+)\s+([\d.]+)\s*["']/i);
  if (vbMatch) {
    const w = parseFloat(vbMatch[3]);
    const h = parseFloat(vbMatch[4]);
    if (w > 0 && h > 0) {
      return { width: w, height: h };
    }
  }
  const wMatch = svgString.match(/\bwidth=["']([\d.]+)p?x?["']/i);
  const hMatch = svgString.match(/\bheight=["']([\d.]+)p?x?["']/i);
  if (wMatch && hMatch) {
    const w = parseFloat(wMatch[1]);
    const h = parseFloat(hMatch[1]);
    if (w > 0 && h > 0) {
      return { width: w, height: h };
    }
  }
  return null;
}

/**
 * Prepares SVG markup for high-DPI resolution-independent rendering.
 * Strips restrictive inline max-width styles and ensures vector precision attributes.
 */
function prepareLightboxSvg(svgString) {
  if (!svgString || typeof svgString !== 'string') return '';
  let cleaned = svgString;
  // Remove hardcoded max-width styles that Mermaid injects (e.g. style="max-width: 600px;")
  cleaned = cleaned.replace(/style="([^"]*?)max-width:\s*[\d.]+px;?([^"]*?)"/gi, 'style="$1$2"');
  // Inject vector rendering precision attributes on root <svg> if missing
  if (!cleaned.includes('shape-rendering=')) {
    cleaned = cleaned.replace(/<svg\b/i, '<svg shape-rendering="geometricPrecision" text-rendering="geometricPrecision" ');
  }
  return cleaned;
}

export function DiagramLightbox({
  isOpen,
  onClose,
  svgContent: initialSvg,
  title = 'Architecture Diagram',
  rawChart = '',
}) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [copiedSvg, setCopiedSvg] = useState(false);
  const [renderedSvg, setRenderedSvg] = useState(initialSvg || '');

  const viewportRef = useRef(null);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const panStartRef = useRef({ x: 0, y: 0 });

  const svgToDisplay = renderedSvg || initialSvg || '';
  const baseDims = useMemo(() => getSvgBaseDimensions(svgToDisplay), [svgToDisplay]);
  const cleanSvg = useMemo(() => prepareLightboxSvg(svgToDisplay), [svgToDisplay]);

  // Compute layout dimensions scaled by zoom so vectors are re-rasterized at native physical DPI
  const layoutDims = useMemo(() => {
    if (!baseDims) return null;
    const maxW = typeof window !== 'undefined' ? Math.max(320, window.innerWidth * 0.85) : 800;
    const maxH = typeof window !== 'undefined' ? Math.max(240, window.innerHeight * 0.78) : 600;
    const fitRatio = Math.min(1, maxW / baseDims.width, maxH / baseDims.height);
    const baseW = Math.max(280, Math.round(baseDims.width * fitRatio));
    const baseH = Math.max(180, Math.round(baseDims.height * fitRatio));
    return {
      width: Math.round(baseW * zoom),
      height: Math.round(baseH * zoom),
    };
  }, [baseDims, zoom]);

  // Sync or compile SVG whenever lightbox opens or content updates
  useEffect(() => {
    if (!isOpen) return;

    if (initialSvg && initialSvg.trim()) {
      setRenderedSvg(initialSvg);
    } else if (rawChart && rawChart.trim()) {
      const renderId = `nexai-lb-${Date.now()}`;
      mermaid
        .render(renderId, rawChart.trim())
        .then(({ svg }) => {
          setRenderedSvg(svg);
        })
        .catch((err) => {
          console.error('Lightbox mermaid compilation fallback failed:', err);
        });
    }
  }, [initialSvg, rawChart, isOpen]);

  // Reset zoom & pan whenever the lightbox is opened
  useEffect(() => {
    if (isOpen) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setIsDragging(false);
    }
  }, [isOpen]);

  // Lock body scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Escape key listener to close modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Handle Ctrl + Wheel and standard wheel zooming inside the viewport
  useEffect(() => {
    if (!isOpen) return;
    const viewportEl = viewportRef.current;
    if (!viewportEl) return;

    const handleWheel = (e) => {
      e.preventDefault();
      e.stopPropagation();

      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      setZoom((prevZoom) => {
        const next = Math.min(5.0, Math.max(0.2, Number((prevZoom * factor).toFixed(2))));
        return next;
      });
    };

    viewportEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      viewportEl.removeEventListener('wheel', handleWheel);
    };
  }, [isOpen]);

  // Global mouseup to release drag anywhere in window
  useEffect(() => {
    if (!isDragging) return;
    const handleGlobalMouseUp = () => {
      setIsDragging(false);
    };
    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => {
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [isDragging]);

  const handleMouseDown = (e) => {
    // Only primary (left) button initiates dragging
    if (e.button !== 0) return;
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    panStartRef.current = { ...pan };
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    e.preventDefault();
    const deltaX = e.clientX - dragStartRef.current.x;
    const deltaY = e.clientY - dragStartRef.current.y;
    setPan({
      x: panStartRef.current.x + deltaX,
      y: panStartRef.current.y + deltaY,
    });
  };

  // Touch gesture support for mobile / tablets
  const handleTouchStart = (e) => {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      setIsDragging(true);
      dragStartRef.current = { x: touch.clientX, y: touch.clientY };
      panStartRef.current = { ...pan };
    }
  };

  const handleTouchMove = (e) => {
    if (!isDragging || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const deltaX = touch.clientX - dragStartRef.current.x;
    const deltaY = touch.clientY - dragStartRef.current.y;
    setPan({
      x: panStartRef.current.x + deltaX,
      y: panStartRef.current.y + deltaY,
    });
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  const handleZoomIn = () => {
    setZoom((z) => Math.min(5.0, Number((z * 1.25).toFixed(2))));
  };

  const handleZoomOut = () => {
    setZoom((z) => Math.max(0.2, Number((z * 0.8).toFixed(2))));
  };

  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleCopySvg = async (e) => {
    e.stopPropagation();
    const svgToCopy = renderedSvg || initialSvg;
    if (!svgToCopy) return;
    try {
      await navigator.clipboard.writeText(svgToCopy);
      setCopiedSvg(true);
      toast.success('Diagram SVG copied to clipboard');
      setTimeout(() => setCopiedSvg(false), 2000);
    } catch {
      toast.error('Failed to copy SVG');
    }
  };

  const handleDownloadSvg = (e) => {
    e.stopPropagation();
    const svgToDownload = renderedSvg || initialSvg;
    if (!svgToDownload) return;
    try {
      const blob = new Blob([svgToDownload], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nexai-diagram-${Date.now()}.svg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Diagram SVG downloaded');
    } catch {
      toast.error('Failed to download SVG');
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={`Interactive Diagram View: ${title}`}
    >
      {/* Top Floating Glass Header */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <span className={styles.badge}>
            <Workflow size={14} />
            <span>Architecture Diagram</span>
          </span>
          <span className={styles.titleText} title={title}>
            {title}
          </span>
        </div>

        {/* Center: Zoom Controls & Percentage Indicator */}
        <div className={styles.headerCenter}>
          <div className={styles.zoomControls}>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={handleZoomOut}
              title="Zoom out"
              aria-label="Zoom out"
              disabled={zoom <= 0.2}
            >
              <ZoomOut size={13} />
            </button>
            <button
              type="button"
              className={cn(styles.zoomPill, (zoom !== 1 || pan.x !== 0 || pan.y !== 0) && styles.isModified)}
              onClick={handleReset}
              title="Click to reset zoom & position (100%)"
              aria-label="Reset zoom and position"
            >
              <span>{Math.round(zoom * 100)}%</span>
              {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
                <RotateCcw size={10} className={styles.resetIcon} />
              )}
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={handleZoomIn}
              title="Zoom in"
              aria-label="Zoom in"
              disabled={zoom >= 5.0}
            >
              <ZoomIn size={13} />
            </button>
          </div>
        </div>

        {/* Right: Actions and Close Button */}
        <div className={styles.headerRight}>
          <button
            type="button"
            className={cn(styles.actionBtn, copiedSvg && styles.copied)}
            onClick={handleCopySvg}
            title={copiedSvg ? 'Copied SVG to clipboard' : 'Copy SVG'}
            aria-label="Copy SVG XML"
          >
            {copiedSvg ? <Check size={14} /> : <Copy size={14} />}
          </button>
          <button
            type="button"
            className={styles.actionBtn}
            onClick={handleDownloadSvg}
            title="Download SVG file"
            aria-label="Download SVG"
          >
            <Download size={14} />
          </button>
          <button
            type="button"
            className={cn(styles.actionBtn, styles.closeBtn)}
            onClick={onClose}
            title="Close interactive view (Esc)"
            aria-label="Close interactive view"
          >
            <X size={17} />
          </button>
        </div>
      </header>

      {/* Main Interactive Pannable / Zoomable Viewport with Grab Cursor */}
      <div
        ref={viewportRef}
        className={cn(styles.viewport, isDragging && styles.isDragging)}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {cleanSvg ? (
          <div
            className={styles.diagramCanvas}
            style={
              layoutDims
                ? {
                    transform: `translate(${pan.x}px, ${pan.y}px)`,
                    width: `${layoutDims.width}px`,
                    height: `${layoutDims.height}px`,
                  }
                : {
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    transformOrigin: 'center center',
                  }
            }
            dangerouslySetInnerHTML={{ __html: cleanSvg }}
          />
        ) : (
          <div className={styles.loadingPlaceholder}>
            <Loader2 className={styles.loadingSpinner} size={26} />
            <span>Loading Architecture Diagram...</span>
          </div>
        )}
      </div>

      {/* Bottom Floating Status & Navigation Guide */}
      <footer className={styles.footerHint}>
        <Hand size={13} className={styles.handIcon} />
        <span>Click & drag to pan • Ctrl + Wheel to zoom • Esc to close</span>
      </footer>
    </div>,
    document.body
  );
}

DiagramLightbox.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  svgContent: PropTypes.string,
  title: PropTypes.string,
};
