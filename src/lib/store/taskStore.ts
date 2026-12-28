import { create } from "zustand";
import type { Task, Folder, ActivityItem, CalendarReminder } from "../types";
import { generateId } from "../utils";
import { useActivityStore } from "./activityStore";
import { encryptedPersist, isStoreHydrated } from "../crypto/encryptedStorage";
import { isVaultUnlocked } from "../crypto/vaultStorage";

const STORE_NAME = "cova-task-store";

type ScheduleFields = Pick<Task, "title" | "startTime" | "endTime"> & { dueDate: string };
type NewTask = Omit<Task, "id" | "createdAt" | "updatedAt">;

function newTaskRecord(task: NewTask): Task {
  const now = new Date().toISOString();
  return { ...task, id: generateId(), createdAt: now, updatedAt: now };
}

function updatedTasks(tasks: Task[], id: string, updates: Partial<Task>) {
  return tasks.map((t) =>
    t.id === id ? { ...t, ...updates, updatedAt: new Date().toISOString() } : t
  );
}

interface TaskState {
  tasks: Task[];
  reminders: CalendarReminder[];
  folders: Folder[];

  saveReminder: (entry: Pick<CalendarReminder, "date" | "title">, id?: string) => Promise<void>;
  deleteReminder: (id: string) => Promise<void>;
  saveBlock: (entry: ScheduleFields, id?: string) => Promise<void>;
  setCompleted: (id: string, done: boolean) => Promise<void>;

  addTask: (task: NewTask) => Task;
  updateTask: (id: string, updates: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  toggleStatus: (id: string) => void;
  getOpenTasks: () => Task[];

  moveTaskToFolder: (id: string, folderId: string | undefined) => void;
  addFolder: (name: string, type?: Folder["type"]) => Folder;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => void;
}

const pushActivity = (activity: Omit<ActivityItem, "id" | "timestamp">) => {
  try {
    useActivityStore.getState().addActivity(activity);
  } catch {
    // silently fail if store is not yet initialized
  }
};

export const useTaskStore = create<TaskState>()(
  encryptedPersist(
    (set, get) => ({
      tasks: [],
      reminders: [],
      folders: [],

      saveReminder: async ({ title, date }, id) => {
        if (id && !get().reminders.some((r) => r.id === id)) throw new Error("Reminder no longer available");
        const now = new Date().toISOString();
        const reminders = id
          ? get().reminders.map((r) => r.id === id ? { ...r, title, date, updatedAt: now } : r)
          : [...get().reminders, { id: generateId(), title, date, createdAt: now, updatedAt: now }];
        return saveCalendarChange({ reminders }, id ? "Reminder updated" : "Reminder added", title);
      },
      deleteReminder: async (id) => {
        const reminder = get().reminders.find((r) => r.id === id);
        if (!reminder) throw new Error("Reminder no longer available");
        const reminders = get().reminders.filter((r) => r.id !== id);
        await saveCalendarChange({ reminders }, "Reminder deleted", reminder.title);
      },
      saveBlock: async (entry, id) => {
        if (id && !get().tasks.some((task) => task.id === id)) throw new Error("Task no longer available");
        const tasks = id
          ? updatedTasks(get().tasks, id, entry)
          : [newTaskRecord({ ...entry, priority: "medium", status: "todo" }), ...get().tasks];
        return saveCalendarChange({ tasks }, id ? "Schedule updated" : "Schedule block added", entry.title);
      },
      setCompleted: async (id, done) => {
        const task = get().tasks.find((t) => t.id === id);
        if (!task) throw new Error("Task no longer available");
        const tasks = updatedTasks(get().tasks, id, { status: done ? "done" : "todo" });
        await saveCalendarChange({ tasks }, done ? "Task completed" : "Task reopened", task.title);
      },

      addTask: (task) => {
        const newTask = newTaskRecord(task);
        set((s) => ({ tasks: [newTask, ...s.tasks] }));
        pushActivity({ type: "tasks", title: "Task created", detail: task.title });
        return newTask;
      },
      updateTask: (id, updates) => {
        set((s) => ({ tasks: updatedTasks(s.tasks, id, updates) }));
        const task = get().tasks.find((t) => t.id === id);
        if (task) {
          pushActivity({ type: "tasks", title: "Task updated", detail: task.title });
        }
      },
      deleteTask: (id) => {
        const task = get().tasks.find((t) => t.id === id);
        set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
        if (task) {
          pushActivity({ type: "tasks", title: "Task deleted", detail: task.title });
        }
      },
      toggleStatus: (id) => {
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== id) return t;
            const statuses: Task["status"][] = ["todo", "in_progress", "done"];
            const next = statuses[(statuses.indexOf(t.status) + 1) % statuses.length];
            return { ...t, status: next, updatedAt: new Date().toISOString() };
          }),
        }));
        const task = get().tasks.find((t) => t.id === id);
        if (task) {
          const labelMap: Record<Task["status"], string> = {
            todo: "To-do",
            in_progress: "In progress",
            done: "Completed",
          };
          pushActivity({
            type: "tasks",
            title: "Task moved to " + labelMap[task.status],
            detail: task.title,
          });
        }
      },
      getOpenTasks: () => get().tasks.filter((t) => t.status !== "done"),

      moveTaskToFolder: (id, folderId) => {
        const task = get().tasks.find((t) => t.id === id);
        const folder = folderId ? get().folders.find((f) => f.id === folderId) : null;
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === id ? { ...t, folderId, updatedAt: new Date().toISOString() } : t
          ),
        }));
        if (task) {
          pushActivity({
            type: "tasks",
            title: "Moved task",
            detail: task.title + " to " + (folder ? folder.name : "No Folder"),
          });
        }
      },

      addFolder: (name, type = "tasks") => {
        const newFolder: Folder = { id: generateId(), name, type, createdAt: new Date().toISOString() };
        set((s) => ({ folders: [...s.folders, newFolder] }));
        pushActivity({ type: "tasks", title: "Created folder", detail: name });
        return newFolder;
      },

      renameFolder: (id, name) => {
        set((s) => ({
          folders: s.folders.map((f) => (f.id === id ? { ...f, name } : f)),
        }));
        pushActivity({ type: "tasks", title: "Renamed folder", detail: name });
      },

      deleteFolder: (id) => {
        const folder = get().folders.find((f) => f.id === id);
        set((s) => ({
          folders: s.folders.filter((f) => f.id !== id),
          tasks: s.tasks.map((t) =>
            t.folderId === id ? { ...t, folderId: undefined, updatedAt: new Date().toISOString() } : t
          ),
        }));
        if (folder) {
          pushActivity({ type: "tasks", title: "Deleted folder", detail: folder.name });
        }
      },
    }),
    {
      name: STORE_NAME,
      partialize: (state) => ({
        tasks: state.tasks,
        reminders: state.reminders,
        folders: state.folders,
      }),
    }
  )
);

// Zustand persist returns the encrypted write from setState. Roll back a
// failed optimistic edit only if no subsequent mutation has superseded it.
async function saveCalendarChange(
  patch: Pick<TaskState, "tasks"> | Pick<TaskState, "reminders">,
  title: string,
  detail: string,
) {
  if (!isVaultUnlocked() || !isStoreHydrated(STORE_NAME)) throw new Error("Tasks unavailable");
  const before = useTaskStore.getState();
  const write = useTaskStore.setState(patch);
  const after = useTaskStore.getState();
  try {
    await write;
  } catch (error) {
    if (useTaskStore.getState() === after && isVaultUnlocked()) {
      await useTaskStore.setState({ tasks: before.tasks, reminders: before.reminders });
    }
    throw error;
  }
  pushActivity({ type: "tasks" in patch ? "tasks" : "calendar", title, detail });
}
