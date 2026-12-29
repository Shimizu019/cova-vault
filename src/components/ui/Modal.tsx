import { useEffect, useRef, ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@lib/utils';
import { createPortal } from 'react-dom';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  overlayClassName?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const sizeClasses = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-2xl',
};

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  footer,
  overlayClassName,
  size = 'md',
}: ModalProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    const panel = contentRef.current;
    if (!isOpen || !panel) return;
    const previous = document.activeElement;
    const focusable = () => Array.from(panel.querySelectorAll<HTMLElement>(
      'button:enabled, input:enabled, select:enabled, textarea:enabled, a[href], [tabindex="0"]'
    )).filter((element) => element.getClientRects().length > 0);

    if (!panel.contains(previous)) {
      triggerRef.current = previous instanceof HTMLElement ? previous : null;
      const initial = panel.querySelector<HTMLElement>('[data-initial-focus]') ?? focusable()[0];
      initial?.focus({ preventScroll: true });
    }
    const keepFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const controls = focusable();
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!panel.contains(document.activeElement) || document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener('keydown', keepFocus);
    return () => {
      document.removeEventListener('keydown', keepFocus);
      // Strict Mode replays effects while a newly mounted dialog is still open.
      if (!panel.isConnected) {
        const trigger = triggerRef.current;
        if (trigger?.isConnected) trigger.focus({ preventScroll: true });
        triggerRef.current = null;
      }
    };
  }, [isOpen]);

  if (!isOpen || typeof window === 'undefined') return null;

  const content = (
    <div
      className={cn('modal-overlay', overlayClassName)}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div ref={contentRef} className={cn('modal-content overscroll-contain', sizeClasses[size])}>
        <div className="modal-header">
          <h2 id="modal-title" className="text-base font-semibold text-cova-text">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-11 -my-1.5 -mr-2 flex items-center justify-center rounded-lg text-cova-textMuted hover:bg-cova-surfaceHover hover:text-cova-text transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
