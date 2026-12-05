import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

import Button from './Button.jsx';
import useFocusTrap from '../../hooks/useFocusTrap.jsx';

// Literal class names so Tailwind's scanner keeps them.
const SIZES = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

/**
 * Accessible modal dialog.
 *  - Rendered in a portal, with role="dialog" and aria-modal.
 *  - Traps focus, closes on Escape, locks page scroll, restores focus on close.
 *  - Mark the element that should receive initial focus with `data-autofocus`.
 *  - Becomes a bottom sheet on phones.
 */
export default function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  closeOnOverlayClick = true,
  showCloseButton = true,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useFocusTrap(dialogRef, open, { onEscape: onClose });

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[45] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 animate-fade-in bg-ink/50"
        aria-hidden="true"
        onMouseDown={closeOnOverlayClick ? onClose : undefined}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={`card relative flex max-h-[90vh] w-full animate-fade-in flex-col rounded-b-none shadow-overlay sm:rounded-b-lg ${
          SIZES[size] ?? SIZES.md
        }`}
      >
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-1 text-sm text-ink-soft">
                {description}
              </p>
            )}
          </div>
          {showCloseButton && (
            <Button
              variant="ghost"
              iconOnly
              leftIcon={X}
              aria-label="Close dialog"
              onClick={onClose}
              className="-mr-1 -mt-1 shrink-0"
            />
          )}
        </div>

        {children && <div className="overflow-y-auto px-4 pb-4 sm:px-5">{children}</div>}

        {footer && (
          <div className="flex flex-col-reverse gap-2 border-t border-line p-4 sm:flex-row sm:justify-end sm:px-5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}