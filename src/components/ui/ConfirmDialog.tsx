import { Modal } from '@components/ui/Modal';
import { Button } from '@components/ui/Button';

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

/**
 * Phone-friendly confirmation dialog built on the shared bottom-sheet Modal.
 * Replaces window.confirm, which is styled by the OS and inconsistent with
 * the Cova Vault design system.
 */
export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
}: ConfirmDialogProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} className="flex-1 sm:flex-none min-h-12">
            {cancelLabel}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="flex-1 sm:flex-none min-h-12"
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-cova-textSecondary py-1">{message}</p>
    </Modal>
  );
}