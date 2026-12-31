// ============================================================================
// Cova Type Definitions
// ============================================================================

/** Theme mode for the application */
export type Theme = 'dark' | 'light';

/** Cova accent color choices */
export type AccentColor = 'violet' | 'blue' | 'green' | 'orange' | 'pink' | 'red';

/** Font size preferences */
export type FontSize = 'small' | 'medium' | 'large';

/** Layout density */
export type LayoutDensity = 'compact' | 'comfortable' | 'spacious';

/** Where the user prefers backup/export files to be written (native only). */
export type BackupStorageLocation = 'app' | 'documents' | 'sdcard';

/** Supported UI languages */
export type Language =
  | 'en'    // English
  | 'fil'   // Filipino / Tagalog
  | 'ko'    // Korean
  | 'zh'    // Chinese (Simplified)
  | 'ja'    // Japanese
  | 'es'    // Spanish
  | 'fr'    // French
  | 'de'    // German
  | 'vi'    // Vietnamese
  | 'id'    // Bahasa Indonesia
  | 'pt'    // Portuguese
  | 'ar';   // Arabic

/** Status type for activities and items */
export type ItemStatus = 'credentials' | 'notes' | 'tasks' | 'wallet' | 'savings' | 'calendar';

// ============================================================================
// Core entities
// ============================================================================

/** Application user */
export interface User {
  id: string;
  name: string;
  displayName: string;
  email: string;
  avatarInitial: string;
  avatarUrl?: string;
  createdAt: string;
}

/** Password credential */
export interface Credential {
  id: string;
  name: string;
  username: string;
  password: string;
  website: string;
  folderId?: string;
  tags: string[];
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Secure note */
export interface Note {
  id: string;
  title: string;
  content: string;
  folderId?: string;
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A date-only entry, independent of task status and folders. */
export interface CalendarReminder {
  id: string;
  title: string;
  date: string;
  createdAt: string;
  updatedAt: string;
}

/** Task item */
export interface Task {
  id: string;
  title: string;
  description?: string;
  dueDate?: string;
  /** Optional local wall times (HH:mm). Tasks without a range are all-day. */
  startTime?: string;
  endTime?: string;
  priority: 'low' | 'medium' | 'high';
  status: 'todo' | 'in_progress' | 'done';
  folderId?: string;
  createdAt: string;
  updatedAt: string;
}

/** Budget for a spending category */
export interface Budget {
  id: string;
  category: string;
  limit: number;
  createdAt: string;
  updatedAt: string;
}

export type WalletType = 'cash' | 'digital' | 'bank' | 'other';

export const walletColors = [
  'graphite', 'slate', 'pine', 'emerald', 'teal',
  'ocean', 'indigo', 'violet', 'plum', 'rose',
  'burgundy', 'ruby', 'copper', 'amber', 'espresso',
] as const;
export type WalletColor = typeof walletColors[number];

/** A wallet (Cash, GCash, Maya, etc.) */
export interface Wallet {
  id: string;
  name: string;
  type: WalletType;
  cardColor?: WalletColor;
  currency: string; // e.g., 'PHP'
  icon?: string; // lucide-react icon name
  createdAt: string;
  updatedAt: string;
}

/** Transfer relationship between wallets */
export interface Transfer {
  id: string;
  amount: number;
  sourceWalletId: string;
  destinationWalletId: string;
  date: string;
  note?: string;
  createdAt: string;
}

/** Wallet transaction (Philippine Peso PHP) */
export interface WalletRecord {
  id: string;
  walletId: string;          // which wallet this record belongs to
  date: string;
  time: string;
  description: string;
  category: string;
  amount: number;
  type: 'income' | 'expense' | 'transfer';
  cashGiven?: number;
  change?: number;
  note?: string;
  // Transfer specific fields (only meaningful when type === 'transfer')
  destinationWalletId?: string; // where money goes
  // Provenance tag separating the two independent features:
  // - 'wallet' (or undefined on legacy records): a real wallet transaction that affects the wallet balance
  // - 'tracker': a Wallet Tracker-only expense that NEVER affects any wallet balance
  source?: 'wallet' | 'tracker';
  createdAt: string;
  updatedAt: string;
}

/** Recent activity entry */
export interface ActivityItem {
  id: string;
  type: ItemStatus;
  title: string;
  detail: string;
  timestamp: string;
}

/** Savings goal */
export interface SavingsGoal {
  id: string;
  name: string;
  target: number;
  current: number;
  createdAt: string;
}

/** Folder for organization */
export interface Folder {
  id: string;
  name: string;
  type: 'credentials' | 'notes' | 'tasks' | 'mixed';
  createdAt: string;
}

// ============================================================================
// Settings & navigation
// ============================================================================

export type WidgetView = 'wallet' | 'tracker' | 'tasks' | 'schedule' | 'calendar' | 'overview';

export interface AppSettings {
  theme: Theme;
  accentColor: AccentColor;
  fontSize: FontSize;
  layoutDensity: LayoutDensity;
  language: Language;
  notifications: boolean;
  twoFactorEnabled: boolean;
  backupEnabled: boolean;
  autoLock: boolean;
  autoLockTimeout: number;
  showPasswords: boolean;
  clipboardClearDelay: number;
  /** Preferred folder for backup/export files (native Android/Web fallback). */
  backupLocation?: BackupStorageLocation;
  /** Timestamp of the most recent successful encrypted backup export. */
  lastBackupAt?: string;
  /** Save destination returned by the browser or Android document picker. */
  lastBackupLocation?: string;
  /** Filename chosen for the most recent successful backup. */
  lastBackupFilename?: string;
  /** Human-readable place of the most recent backup (e.g. "Internal storage · Downloads"). */
  lastBackupPlace?: string;
  /** Recent backup exports, newest first, so users can see where each file went. */
  backupHistory?: BackupHistoryEntry[];
  lastUnlockedAt?: string;

  /** Onboarding / getting-started flags */
  onboardingComplete?: boolean;
  notificationsRequested?: boolean;
  storageRequested?: boolean;
  widgetEnabled?: boolean;
  widgetView?: WidgetView;
  widgetViews?: Record<string, WidgetView>;
}

/** One recorded backup export: where the file was saved and when. */
export interface BackupHistoryEntry {
  id: string;
  filename: string;
  /** Raw destination returned by the platform (Android content:// URI or web label). */
  location: string;
  /** Friendly, readable place derived from `location`. */
  place: string;
  createdAt: string;
}

export type NavItem = {
  id: string;
  label: string;
  iconName: IconName;
  href: string;
  group: 'module' | 'sample' | 'security';
};

/** Icon names from lucide-react used by nav */
export type IconName =
  | 'LayoutDashboard'
  | 'Key'
  | 'Wallet'
  | 'PiggyBank'
  | 'FileText'
  | 'CheckSquare'
  | 'Folder'
  | 'Star'
  | 'Calendar'
  | 'Clock'
  | 'KeyRound'
  | 'Activity'
  | 'Settings'
  | 'Lock'
  | 'Cloud'
  | 'Copy'
  | 'Eye'
  | 'MoreVertical';

// ============================================================================
// UI helper types
// ============================================================================

export interface SortState {
  field: string;
  direction: 'asc' | 'desc';
}

export interface FilterState {
  search: string;
  category?: string;
  favorite?: boolean;
  tag?: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
  duration?: number;
}
