import Modal from './Modal';
import Button from './Button';
import { Notice } from './Notice';

/** Confirmation dialog for destructive actions, with loading and error states. */
export default function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Keep',
  loading = false,
  error = null,
  onConfirm,
  onCancel,
}) {
  if (!isOpen) return null;
  return (
    <Modal open={isOpen} onClose={loading ? () => {} : onCancel} title={title} size="sm">
      <div className="space-y-4">
        <p className="text-sm text-slate-700">{message}</p>
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant="danger" onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}