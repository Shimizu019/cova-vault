import { useState } from "react";
import { Eye, EyeOff, RefreshCw, FolderOpen, Plus } from "lucide-react";
import { Button } from "@components/ui/Button";
import { Input, Label } from "@components/ui/Input";
import { Modal } from "@components/ui/Modal";
import { useCredentialStore } from "@store";
import { calculatePasswordStrength } from "@lib/utils";
import type { Credential } from "@lib/types";

interface CredentialFormProps {
  initial?: Credential | null;
  onSubmit: (data: { name: string; username: string; password: string; website: string; tags: string[]; folderId?: string }) => void;
}

export function CredentialForm({ initial, onSubmit }: CredentialFormProps) {
  const { folders, addFolder } = useCredentialStore();
  const [name, setName] = useState(initial?.name ?? "");
  const [username, setUsername] = useState(initial?.username ?? "");
  const [password, setPassword] = useState(initial?.password ?? "");
  const [website, setWebsite] = useState(initial?.website ?? "");
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [folderId, setFolderId] = useState<string>(initial?.folderId ?? "");
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");

  const strength = calculatePasswordStrength(password);

  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && tagInput.trim()) {
      e.preventDefault();
      const t = tagInput.trim().toLowerCase();
      if (!tags.includes(t)) setTags([...tags, t]);
      setTagInput("");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Name is required";
    if (!username.trim()) errs.username = "Username is required";
    if (!password.trim()) errs.password = "Password is required";
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setErrors({});
    onSubmit({ name, username, password, website, tags, folderId: folderId || undefined });
  };

  const generatePassword = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()";
    const len = 20;
    setPassword(Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join(""));
    setShowPassword(false);
  };

  const handleCreateFolder = () => {
    if (!newFolderName.trim()) return;
    const folder = addFolder(newFolderName.trim());
    setFolderId(folder.id);
    setShowFolderModal(false);
    setNewFolderName("");
  };

  const selectedFolder = folders.find((f) => f.id === folderId);

  return (
    <>
      <form id="cred-form" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor="cred-name" required>Website Name</Label>
          <Input id="cred-name" value={name} onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Google Workspace" error={errors.name} data-initial-focus />
        </div>
        <div>
          <Label htmlFor="cred-username" required>Username</Label>
          <Input id="cred-username" type="text" value={username}
            onChange={(e) => setUsername(e.target.value)} placeholder="benju or benju@gmail.com" error={errors.username} />
        </div>
        <div>
          <Label htmlFor="cred-password" required>Password</Label>
          <div className="relative">
            <Input id="cred-password" type={showPassword ? "text" : "password"}
              value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password" error={errors.password} className="pr-20" />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-0.5">
              <button type="button" onClick={() => setShowPassword(!showPassword)}
                className="p-1.5 rounded text-cova-textMuted hover:bg-cova-surfaceHover transition-colors"
                aria-label={showPassword ? "Hide password" : "Show password"}>
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
              <button type="button" onClick={generatePassword}
                className="p-1.5 rounded text-cova-textMuted hover:bg-cova-surfaceHover transition-colors"
                aria-label="Generate password">
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>
          {password && (
            <div className="mt-2">
              <div className="flex gap-1 mb-1">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-1.5 flex-1 rounded-full transition-colors"
                    style={{ backgroundColor: i < strength.score ? strength.color : "#1F2232" }} />
                ))}
              </div>
              <div className="flex justify-between">
                <span className="text-xs font-medium" style={{ color: strength.color }}>{strength.label}</span>
                <span className="text-xs text-cova-textMuted">{strength.score}/5</span>
              </div>
            </div>
          )}
        </div>
        <div>
          <Label htmlFor="cred-website">Website</Label>
          <Input id="cred-website" type="url" value={website}
            onChange={(e) => setWebsite(e.target.value)} placeholder="https://example.com" />
        </div>
        <div>
          <Label htmlFor="cred-folder">Folder</Label>
          <div className="flex gap-2">
            <select id="cred-folder" value={folderId} onChange={(e) => setFolderId(e.target.value)} className="input flex-1">
              <option value="">No Folder</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <Button type="button" variant="secondary" onClick={() => setShowFolderModal(true)} title="Create new folder">
              <Plus className="w-4 h-4" />
            </Button>
          </div>
          {selectedFolder && (
            <p className="text-xs text-cova-textMuted mt-1 flex items-center gap-1">
              <FolderOpen className="w-3 h-3" /> {selectedFolder.name}
            </p>
          )}
        </div>
        <div>
          <Label htmlFor="cred-tags">Tags</Label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {tags.map((tag) => (
              <span key={tag} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cova-primary/15 text-cova-primary text-xs font-medium">
                {tag}
                <button type="button" onClick={() => setTags(tags.filter((t) => t !== tag))}
                  className="hover:opacity-70" aria-label={`Remove tag ${tag}`}>&times;</button>
              </span>
            ))}
          </div>
          <Input id="cred-tags" value={tagInput} onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={handleAddTag} placeholder="Type and press Enter to add tags" />
        </div>
      </form>
      <Modal isOpen={showFolderModal} onClose={() => { setShowFolderModal(false); setNewFolderName(""); }}
        title="Create Folder" size="sm" footer={<><Button variant="secondary" onClick={() => { setShowFolderModal(false); setNewFolderName(""); }}>Cancel</Button><Button variant="primary" onClick={handleCreateFolder}>Create &amp; Select</Button></>}>
        <div>
          <Label htmlFor="new-folder-name" required>Folder name</Label>
          <Input id="new-folder-name" value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="e.g. Work accounts" autoFocus />
        </div>
      </Modal>
    </>
  );
}