import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';

interface InfoTooltipProps {
  label: string;
  content: string;
  align?: 'left' | 'right' | 'center';
}

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
}

/**
 * Accessible touch- and keyboard-friendly tooltip popover with 44x44 px hit area
 * and viewport-clamped fixed positioning so it never clips on small screens.
 */
export const InfoTooltip: React.FC<InfoTooltipProps> = ({
  label,
  content,
  align = 'left',
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const tooltipId = useId();

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const margin = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(280, Math.max(200, vw - margin * 2));
    const popoverHeight = popoverRef.current?.offsetHeight ?? 150;

    let preferredLeft = rect.left;
    if (align === 'right') {
      preferredLeft = rect.right - width;
    } else if (align === 'center') {
      preferredLeft = rect.left + rect.width / 2 - width / 2;
    }

    const left = Math.min(Math.max(margin, preferredLeft), vw - width - margin);

    const spaceBelow = vh - rect.bottom - margin;
    const top =
      spaceBelow >= popoverHeight + 8 || rect.top < popoverHeight + 8
        ? Math.min(rect.bottom + 6, vh - popoverHeight - margin)
        : Math.max(margin, rect.top - popoverHeight - 6);

    setCoords({ top, left, width });
  }, [align]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePosition]);

  return (
    <span className="relative inline-flex items-center align-middle">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Ajuda: ${label}`}
        aria-expanded={open}
        aria-controls={open ? tooltipId : undefined}
        className="min-h-[44px] min-w-[44px] -my-3 -mx-2 inline-flex items-center justify-center text-muted hover:text-accent transition-colors cursor-pointer touch-manipulation"
      >
        <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            id={tooltipId}
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords ? `${coords.top}px` : '-9999px',
              left: coords ? `${coords.left}px` : '-9999px',
              width: coords ? `${coords.width}px` : '264px',
            }}
            className="z-50 rounded-xl bg-card border border-strong p-3 shadow-xl text-left animate-fade-in"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-[11px] font-bold text-ink leading-snug">{label}</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar dica"
                className="min-h-[44px] min-w-[44px] -mr-2.5 -mt-2.5 rounded-lg flex items-center justify-center text-muted hover:text-ink cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="mt-1 text-xs font-normal text-muted leading-relaxed">{content}</p>
          </div>,
          document.body,
        )}
    </span>
  );
};
