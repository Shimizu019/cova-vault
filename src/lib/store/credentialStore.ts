import { create } from "zustand";
import type { Credential, Folder } from "../types";
import { generateId } from "../utils";
import { useActivityStore } from "./activityStore";
import { encryptedPersist, isStoreHydrated, pendingStoreWrite } from "../crypto/encryptedStorage";
import { getVaultKey } from "../crypto/vaultStorage";

const storeName = "cova-credential-store";

interface CredentialState {
  credentials: Credential[];
  folders: Folder[];

  addCredential: (cred: Omit<Credential, "id" | "createdAt" | "updatedAt">) => Promise<Credential>;
  updateCredential: (id: string, updates: Partial<Credential>) => Promise<void>;
  deleteCredential: (id: string) => void;
  toggleFavorite: (id: string) => void;
  moveCredentialToFolder: (id: string, folderId: string | undefined) => void;

  addFolder: (name: string, type?: Folder["type"]) => Folder;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => void;

  getCredentialById: (id: string) => Credential | undefined;
  getCredentialsByFolder: (folderId?: string) => Credential[];
  getFolderById: (id: string) => Folder | undefined;
  getFolderCount: (id: string) => number;
  getFavoriteCredentials: () => Credential[];
  getAllTags: () => string[];
}

export const useCredentialStore = create<CredentialState>()(
  encryptedPersist(
    (set, get) => ({
      credentials: [],
      folders: [],

      addCredential: async (cred) => {
        const now = new Date().toISOString();
        const newCred: Credential = { ...cred, id: generateId(), createdAt: now, updatedAt: now };
        await saveCredentials([newCred, ...get().credentials]);
        useActivityStore.getState().addActivity({ type: "credentials", title: "Created credential", detail: cred.name });
        return newCred;
      },

      updateCredential: async (id, updates) => {
        const original = get().getCredentialById(id);
        if (!original) throw new Error("Credential no longer exists.");
        const edited = { ...original, ...updates, id, updatedAt: new Date().toISOString() };
        await saveCredentials(get().credentials.map(c => c.id === id ? edited : c));
        useActivityStore.getState().addActivity({ type: "credentials", title: "Updated credential", detail: edited.name });
      },

      deleteCredential: (id) => {
        const cred = get().credentials.find((c) => c.id === id);
        set((s) => ({ credentials: s.credentials.filter((c) => c.id !== id) }));
        if (cred) useActivityStore.getState().addActivity({ type: "credentials", title: "Deleted credential", detail: cred.name });
      },

      toggleFavorite: (id) => {
        set((s) => ({
          credentials: s.credentials.map((c) =>
            c.id === id ? { ...c, favorite: !c.favorite, updatedAt: new Date().toISOString() } : c
          ),
        }));
      },

      moveCredentialToFolder: (id, folderId) => {
        set((s) => ({
          credentials: s.credentials.map((c) =>
            c.id === id ? { ...c, folderId, updatedAt: new Date().toISOString() } : c
          ),
        }));
        const cred = get().credentials.find((c) => c.id === id);
        const folder = folderId ? get().folders.find((f) => f.id === folderId) : null;
        if (cred) {
          useActivityStore.getState().addActivity({
            type: "credentials",
            title: "Moved credential",
            detail: cred.name + " to " + (folder ? folder.name : "No Folder"),
          });
        }
      },

      addFolder: (name, type = "mixed") => {
        const newFolder: Folder = { id: generateId(), name, type, createdAt: new Date().toISOString() };
        set((s) => ({ folders: [...s.folders, newFolder] }));
        useActivityStore.getState().addActivity({ type: "credentials", title: "Created folder", detail: name });
        return newFolder;
      },

      renameFolder: (id, name) => {
        set((s) => ({
          folders: s.folders.map((f) => (f.id === id ? { ...f, name } : f)),
        }));
        useActivityStore.getState().addActivity({ type: "credentials", title: "Renamed folder", detail: name });
      },

      deleteFolder: (id) => {
        const folder = get().folders.find((f) => f.id === id);
        set((s) => ({
          folders: s.folders.filter((f) => f.id !== id),
          credentials: s.credentials.map((c) =>
            c.folderId === id ? { ...c, folderId: undefined } : c
          ),
        }));
        if (folder) useActivityStore.getState().addActivity({ type: "credentials", title: "Deleted folder", detail: folder.name });
      },

      getCredentialById: (id) => get().credentials.find((c) => c.id === id),
      getCredentialsByFolder: (folderId) =>
        get().credentials.filter((c) => c.folderId === folderId),
      getFolderById: (id) => get().folders.find((f) => f.id === id),
      getFolderCount: (id) => get().credentials.filter((c) => c.folderId === id).length,
      getFavoriteCredentials: () => get().credentials.filter((c) => c.favorite),
      getAllTags: () => [...new Set(get().credentials.flatMap((c) => c.tags))],
    }),
    {
      name: storeName,
      partialize: (state) => ({
        credentials: state.credentials,
        folders: state.folders,
      }),
    }
  )
);

async function saveCredentials(credentials: Credential[]): Promise<void> {
  const session = getVaultKey();
  if (!session || !isStoreHydrated(storeName)) throw new Error("Vault is not ready.");
  const before = useCredentialStore.getState().credentials;
  useCredentialStore.setState({ credentials });
  try {
    const write = pendingStoreWrite(storeName);
    if (!write) throw new Error("Credential write did not start.");
    await write;
  } catch (error) {
    // Undo only this form's change. Never restore records into a new session.
    if (session === getVaultKey() && useCredentialStore.getState().credentials === credentials) {
      useCredentialStore.setState({ credentials: before });
      const rollback = pendingStoreWrite(storeName);
      if (rollback) await Promise.allSettled([rollback]);
    }
    throw error;
  }
  if (session !== getVaultKey()) throw new Error("Vault session ended.");
}
