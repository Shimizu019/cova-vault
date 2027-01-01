# <div align="center"><img src="src/assets/image/CovaLogo.png" alt="Cova Vault" height="80" /></div>

![Status](https://img.shields.io/badge/status-ongoing-success)
![Stack](https://img.shields.io/badge/stack-React%2019%20%7C%20Vite%208%20%7C%20TypeScript-blue)
![License](https://img.shields.io/badge/license-MIT-green)

> A local vault for Android and the web. Manage
> credentials, notes, tasks, finances, savings goals, and more in one place.

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
  - [Core Modules](#core-modules)
  - [Mobile navigation](#mobile-navigation)
  - [PIN unlock](#pin-unlock)
  - [Cross-cutting](#cross-cutting)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Install](#install)
  - [Develop](#develop)
  - [Build](#build)
  - [Preview](#preview)
  - [Lint](#lint)
- [Architecture Notes](#architecture-notes)
  - [State Management](#state-management)
  - [Activity Log](#activity-log)
  - [Folder / Item Relationship](#folder--item-relationship)
  - [PeraLog (Wallet)](#peralog-wallet)
- [Scripts](#scripts)
- [Git Branch Strategy](#git-branch-strategy)
- [License](#license)

---

## Overview

**Cova Vault** is a modular personal vault application built with React 19, TypeScript, and Vite. It bundles
the tools most people need day-to-day — password storage, notes, tasks, finance tracking, savings goals,
favorites, and a unified activity log — into a single, fast, and responsive interface.

Cova stores vault data locally on each device. The browser and Android app do not sync automatically. Keep your original installation and verify a restore before clearing any app or browser data. Version 1 backups require the original vault key and cannot independently restore a fresh installation.

## Features

### Core Modules

| Module | Description |
| ------ | ----------- |
| **Dashboard** | Overview of credentials, notes, tasks, wallet, and savings with a unified activity feed |
| **Credentials** | Secure password storage with username, password, website, tags, favorite toggle, password strength meter, and password generator |
| **PeraLog** | Personal finance tracker: income/expense records, monthly summary, category breakdown, budgets, and balance card |
| **Savings** | Savings goals and progress tracking with persistence across navigation |
| **Notes** | Quick notes with favorites, search, and folder organization |
| **Tasks** | To-dos with status tracking, calendar/schedule integration, and folders |
| **Folders** | Organize credentials, notes, and tasks into persistent, navigable folders |
| **Favorites** | Quick access to your starred credentials and items |
| **Calendar & Schedule** | Select a date to add a task, schedule block, or reminder. Review upcoming entries by day or week. |
| **Password Generator** | Strong random password generator |
| **Activity Log** | Chronological feed of every action taken across all modules |

### Mobile navigation

The bottom bar opens **Vault** (credentials), **Wallet**, **Tasks**, **Schedule**, and **Profile**.
When you open one of these pages, its icon rises into a **Home** shortcut. Tap it to return to the dashboard. Cova respects your device’s reduced motion preference.

- On the dashboard, tap **+** to add a credential, note, task, schedule block, reminder, wallet, or savings goal.
- On a page with a dedicated **+** button, tap it to open that page's form directly. For example, **+** in **Vault** opens a new credential.
- Open the side menu for **Calendar** and **Settings**. In Calendar, swipe between months, tap a date for its agenda, or tap **Today** to jump back. The week starts on Monday.

### PIN unlock

1. Unlock with your master password and open **Settings > Security > Vault access > Add PIN**.
2. Confirm your master password and enter your PIN twice. Use at least four digits. Six or more are recommended.
3. Lock the vault and tap **Use PIN**. Enable **Show PIN first** in Security to open the keypad by default. Tap **Password** on the keypad to switch back.

**Keep your master password.** After five incorrect PIN attempts, unlock with your master password and set up a new PIN. Changing your master password also removes the PIN. Encrypted backups exclude PIN enrollment.

### Backup and restore

1. Open **Settings → Backup & Export**. On Android, tap **Choose location** and create or select a dedicated folder such as `Documents/Cova Backups`. Android remembers the folder on this installation. Use **Change location** to choose another destination. Existing files stay where you saved them.
2. Tap **Create encrypted backup** to write a new version 2 JSON file. If you have not set a location, Android asks where to save that file.
3. Tap **Search for backups** to check selected folders and subfolders. If no folder is set, use **Choose folder and search**. You can also **Choose a file manually**. Manage access under **Search locations**. Additional folders are read-only. Browser selections last for the current visit.
4. Select a result and tap **Review restore**. Confirm before replacing your records and profile. Restoring into an existing vault turns off the home screen widget and locks the vault. Unlock with the destination password or PIN.

On a **fresh Android installation**, complete onboarding and tap **Find existing backup** before setting up a new vault. Select your backup folder again or choose the file manually. Review the version 2 backup and enter the master password used when you created it. That password unlocks the restored vault. Set up a new PIN after unlocking if desired.

Search stays on the device and stops when you leave the app. Results show the filename, folder, size and date. Search skips files over 16 MB and stops at 50,000 entries or 500 matches. Use manual selection for larger files.

Version 1 files require the original vault. Keep the original installation and verify your backup before clearing any data. See the [Android signing and upgrade notes](docs/android-release-signing.md).

When testing in Mobile Preview, refresh the page in the same browser profile using the same address and port. Switching between localhost and a network IP opens a separate browser vault.

### Cross-cutting

- **Security settings** include optional PIN unlock, an inactivity timeout, and a clipboard clearing interval.
- **Single source of truth** — every module reads from and writes to its own `zustand` store
- **Centralized activity logging** — creates, updates, deletes, moves, toggles, and folder operations all log to a unified `useActivityStore` consumed by the Dashboard and Activity page
- **Responsive layout** — collapsible sidebar on desktop; slide-in drawer on mobile
- **Mobile-first** — bottom-sheet modals, adaptive per-page padding, safe-area inset for notched phones, and per-page responsive tweaks
- **Light/dark theming** — `tailwindcss` with custom `cova-*` design tokens
- **Accessible** — ARIA labels, semantic landmarks, keyboard-navigable controls, focus management, and reduced-motion-friendly animations

## Tech Stack

| Layer | Technology |
| ----- | ---------- |
| Framework | React 19 |
| Android runtime | Capacitor 8 |
| Language | TypeScript |
| Build tool | Vite 8 |
| Routing | React Router 7 |
| State | Zustand 5 (with `persist` middleware) |
| Styling | Tailwind CSS 3 + custom CSS variables |
| Icons | Lucide React |
| Linting | Oxlint |

## Project Structure

```text
cova-vault/
+-- index.html                 # App entry HTML
+-- package.json
+-- vite.config.ts
+-- tailwind.config.js
+-- tsconfig*.json
+-- src/
    +-- main.tsx               # App bootstrap
    +-- App.tsx                # Root component
    +-- index.css              # Global styles + tailwind layers
    +-- assets/image/          # Logos and static images
    |   +-- CovaLogo.png
    |   +-- lockLogo.png
    +-- components/
    |   +-- layout/            # AppShell, PrimarySidebar, SecondarySidebar
    |   +-- ui/                # Reusable UI primitives (Button, Modal, Input, etc.)
    |   +-- features/          # Feature-specific components (credentials, settings, etc.)
    +-- pages/                 # Route-level components (Dashboard, Credentials, Wallet, ...)
    +-- routes/                # AppRoutes - the route tree
    +-- lib/
        +-- types.ts           # Shared TypeScript interfaces
        +-- utils.ts           # Helpers (cn, generateId, password strength, etc.)
        +-- store/             # Zustand stores (credential, note, task, wallet, savings, activity, settings, ui)
```

## Getting Started

### Prerequisites

- **Node.js** 20+ (Vite 8 requires a modern Node)
- **npm** 10+ (or `pnpm` / `yarn`)

### Install

```bash
npm install
```

### Develop

```bash
npm run dev
```

Opens a Vite dev server with HMR. By default it serves on `http://localhost:5173`.

### Build

```bash
npm run build
```

Produces a production build in `dist/`. Output is `tsc -b && vite build` (type-check then bundle).

### Preview

```bash
npm run preview
```

Serves the production build locally for verification.

### Lint

```bash
npm run lint
```

Runs `oxlint` across the project.

## Architecture Notes

### State Management

Each domain has its own Zustand store under `src/lib/store/`:

- `useCredentialStore` — credentials, folders
- `useNoteStore` — notes, folders
- `useTaskStore` — tasks, folders
- `useWalletStore` — wallet records, budgets
- `useSavingsStore` — savings goals
- `useActivityStore` — centralized activity log
- `useSettingsStore` — user profile, app settings
- `useUIStore` — UI-only state (sidebar collapsed, toasts, search query, password visibility)

In the browser, encrypted vault records use `localStorage`. IndexedDB holds the sealed PIN enrollment and a non-extractable key. On Android, vault records use Capacitor Preferences. Android Keystore protects the PIN enrollment stored in the app's no-backup directory.

### Activity Log

`useActivityStore` is the single source of truth for activity tracking. Every module dispatches
`addActivity(...)` on meaningful actions (create/update/delete/toggle/move/rename). The Dashboard
and Activity page consume this centralized list to render the recent activity widget.

### Folder / Item Relationship

`Folder.folderId` links items to folders across Credentials, Notes, and Tasks. The stores expose:

- `useCredentialStore`: `addFolder`, `renameFolder`, `deleteFolder`, `moveCredentialToFolder(id, folderId | undefined)`, `getCredentialsByFolder`, `getFolderCount`, `getFolderById`
- `useNoteStore`: `addFolder`, `renameFolder`, `deleteFolder`, `moveNoteToFolder(id, folderId | undefined)`
- `useTaskStore`: `addFolder`, `renameFolder`, `deleteFolder`, `moveTaskToFolder(id, folderId | undefined)`

Folders can be module-specific (`type: 'credentials' | 'notes' | 'tasks'`) or `mixed`. Deleting a folder does not delete the items inside; instead, their `folderId` is set to `undefined` and they appear under **No Folder**.

### PeraLog (Wallet)

Wallet records use a small, well-defined schema:

```ts
type WalletRecord = {
  id: string;
  type: "income" | "expense";
  amount: number;          // positive number
  cashGiven?: number;      // for cash payments only
  change?: number;         // cashGiven - amount, when applicable
  category: string;
  time: string;           // ISO timestamp
  note?: string;
  updatedAt: string;
};
```

The balance is derived (sum of all records), so there is no separate balance field to keep in sync. A
"starting balance" is stored as a record with `id: "starting-balance"` and is excluded from monthly
income totals to avoid double-counting.

## Scripts

| Command | What it does |
| ------- | ------------ |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check (`tsc -b`) and build |
| `npm run lint` | Run Oxlint |
| `npm run preview` | Serve the production build locally |

## Git Branch Strategy

### main

The `main` branch contains the official stable version of Cova Vault.

Only tested and release-ready code should be merged into `main`, through a pull
request after the beta release process below has passed. `main` is never used as
a development branch.

### Beta-Release.apk

The `Beta-Release.apk` branch is the beta, development, and testing branch. It
hosts bug fixes, new features, UI improvements, Android build fixes, persistence
fixes, security fixes, release-candidate preparation, and beta testing. Changes
are tested here before they become part of an official release.

New work is developed on branches cut from `Beta-Release.apk`:

- `feature/*` — new features (e.g. `feature/new-calendar`, `feature/backup-system`)
- `bugfix/*` — bug fixes (e.g. `bugfix/credential-persistence`)
- `fix/*` — targeted fixes (e.g. `bugfix/android-signing`)

Unfinished features and fixes stay in beta and are **not** merged into `main`.

### Installing Cova Beta alongside Cova Vault

| Android build | Launcher name | Application ID |
| --- | --- | --- |
| Stable (`vX.Y.Z`) | Cova Vault | `com.cova.vault` |
| Beta (`vX.Y.Z-beta`, `vX.Y.Z-beta.N`) and local development | Cova Beta | `com.cova.vault.beta` |

Both apps can stay installed. Each has its own vault, master password, PIN,
settings and widget. On first launch, Cova Beta starts empty.

**Check for updates** and **What's new** in About use the installed build's
channel. Stable releases publish `app-CovaVault-vX.Y.Z.apk`. Beta prereleases
publish `app-CovaBeta-vX.Y.Z-beta.apk` or `app-CovaBeta-vX.Y.Z-beta.N.apk`.
The tag, GitHub prerelease flag and uploaded APK must all match. Older betas
with the original app ID are excluded. Local builds preview the beta feed.

**Keep older betas named Cova Vault installed.** Their records stay in the
original installation. To copy data, use a version 2 encrypted backup and
verify the restored records before retiring the original. Version 1 backups
require the original vault. See [Android signing and migration](docs/android-release-signing.md).

### Development Flow

```text
feature/*   bugfix/*   fix/*
     │          │         │
     └──────────┼─────────┘
                ▼
      Beta-Release.apk
                │
          Beta testing
                │
  Final verification / release candidate
                │
                ▼
              main
                │
                ▼
     Official Release (vX.Y.Z)
```

Promotion from `Beta-Release.apk` to `main` happens only after: tests, lint,
production build, Android build verification, persistence/authentication/settings/
responsive-UI checks, and final review — via pull request.

Tag the first beta as `vX.Y.Z-beta`. For subsequent builds of the same version,
increase the suffix from `-beta.1` through `-beta.998`. Each gets a higher
[Android version code](docs/android-release-signing.md#version-code-scheme).
Cut stable tags only from `main`. Preserve existing tags and releases.

### Continuous Integration

- `.github/workflows/ci.yml` — `lint` and `build` jobs on every push and pull
  request targeting `main` or `Beta-Release.apk`.
- `.github/workflows/release.yml` — Android release build, APK identity/signing
  verification, and GitHub Release publication. Triggered only by pushing a `v*`
  tag (beta or stable) or by manual dispatch with a tag input; it does not run on
  branch pushes.

## License

MIT - see [LICENSE](./LICENSE).
