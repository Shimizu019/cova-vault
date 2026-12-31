import { useRef, useState } from "react";
import { Modal } from "@components/ui/Modal";
import { Button } from "@components/ui/Button";
import { useCredentialStore, useUIStore } from "@store";
import { CredentialForm } from "./CredentialModalForm";
import type { Credential } from "@lib/types";

interface CredentialModalProps {
  isOpen: boolean;
  onClose: () => void;
  editCredential?: Credential | null;
  initialPassword?: string;
}

export function CredentialModal({ isOpen, onClose, editCredential, initialPassword }: CredentialModalProps) {
  const { addCredential, updateCredential } = useCredentialStore();
  const { addToast } = useUIStore();

  const inFlight = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const close = () => {
    if (inFlight.current) return;
    setError("");
    onClose();
  };

  const handleSubmit = async (data: { name: string; username: string; password: string; website: string; tags: string[]; folderId?: string }) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError("");
    try {
      if (editCredential) await updateCredential(editCredential.id, data);
      else await addCredential({ ...data, favorite: false });
    } catch {
      setError("Could not save this credential. Check available storage and try again.");
      return;
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
    addToast(editCredential ? "Credential updated successfully" : "Credential created successfully", "success");
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title={editCredential ? "Edit Credential" : "New Credential"}
      size="lg"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={close} disabled={saving}>Cancel</Button>
          <Button type="submit" form="cred-form" variant="primary" disabled={saving} aria-busy={saving}>
            {saving ? "Saving…" : editCredential ? "Save Changes" : "Create"}
          </Button>
        </>
      }
    >
      <fieldset disabled={saving} className="min-w-0">
        <CredentialForm initial={editCredential} initialPassword={initialPassword} onSubmit={handleSubmit} />
      </fieldset>
      {error && <p role="alert" className="mt-3 text-sm text-cova-danger">{error}</p>}
    </Modal>
  );
}
