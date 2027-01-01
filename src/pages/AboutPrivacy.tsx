import type { ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import { APP_NAME } from '@lib/appName';
import { AboutSubHeader, AboutSubLayout } from '@components/features/about/AboutShared';

const LAST_UPDATED = APP_NAME === 'Cova Beta' ? 'January 1, 2027' : 'December 29, 2026';


function PolicySection({ index, title, children }: { index: string; title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="card p-5">
      <h2 className="text-base font-semibold text-cova-text">
        <span className="text-cova-primary mr-2">{index}</span>
        {title}
      </h2>
      <div className="mt-2 space-y-2 text-sm text-cova-textSecondary leading-relaxed">{children}</div>
    </section>
  );
}

export function AboutPrivacy() {
  return (
    <AboutSubLayout>
      <AboutSubHeader
        icon={ShieldCheck}
        title="Privacy Policy"
        subtitle={`Last updated: ${LAST_UPDATED}`}
      />
      <div className="space-y-4">
        <PolicySection index="1." title="Overview">
          <p>
            Cova Vault is a local-first personal vault. There is no Cova Vault account, no
            cloud sync, and no server that receives your data. Everything you store stays
            on your own device unless you personally choose to share or export it.
          </p>
        </PolicySection>

        <PolicySection index="2." title="Data Storage">
          <p>
            Your vault is kept in encrypted on-device storage. On the web it persists in
            your browser&apos;s local storage via encrypted persistence; on Android it uses
            the app&apos;s private native storage. The encryption key is derived from your
            master password using industry-standard key derivation, and the vault payload
            is encrypted with AES-256.
          </p>
        </PolicySection>

        <PolicySection index="3." title="Personal Information">
          <p>
            Your optional profile name, email address, and avatar are stored locally.
          </p>
        </PolicySection>

        <PolicySection index="4." title="Local Data">
          <p>
            Smart Backup Search checks JSON files in folders you select, including their subfolders.
            Searches run locally at your request and stop when you leave the app. On Android, Cova
            remembers your selections and can save new backups to the folder you set as your backup
            location. Remove access in Backup &amp; Export under Search locations. You can also choose
            a single file. Cova never uploads or automatically restores a backup.
          </p>
          <p>
            Credentials, notes, tasks, wallet entries, savings goals, folders, favorites,
            calendar items, and the activity log all live in the encrypted vault on your
            device. Locking Cova closes your session and clears the open vault data.
          </p>
          <p>
            Copying puts the selected text on your system clipboard. Android marks
            copied credentials as sensitive. Automatic clearing depends on the app
            staying open and having clipboard access. Other apps and clipboard history
            may retain copies.
          </p>
          <p>
            Android widgets are optional. Cova encrypts a separate copy of the selected
            details on this device. Your launcher can display those details while the
            vault is locked, including wallet names, your display name, balances, spending,
            task and reminder titles, dates or savings progress. Anyone using the home
            screen can reveal hidden balances. Turn widgets off in Settings to clear this copy.
          </p>
        </PolicySection>

        <PolicySection index="5." title="Third-Party Services">
          <p>
            Inter and JetBrains Mono are bundled with the app. Opening the changelog
            or checking for updates contacts GitHub for public release information.
            GitHub receives connection details such as your IP address. These requests
            do not include vault entries.
          </p>
        </PolicySection>

        <PolicySection index="6." title="Security">
          <p>
            PIN unlock uses protected data stored on this device. Choose a strong, unique master password and keep your
            device itself locked. Anyone with access to your unlocked device can access
            the vault, so use the Lock feature and automatic locking when stepping away.
          </p>
        </PolicySection>

        <PolicySection index="7." title="Data Deletion">
          <p>
            You can delete individual items at any time from within each module, and clear
            the activity log from Settings. To remove everything, use the reset / forgot
            password flow on the Lock screen, which wipes the encrypted vault and all
            local data, or simply uninstall the app.
          </p>
        </PolicySection>

        <PolicySection index="8." title="Updates to This Policy">
          <p>
            If this policy changes, the updated text will ship inside the app with the new
            version. Continued use of the app after an update means you accept the revised
            policy. The history of changes is visible in the public release notes under
            About → What&apos;s new.
          </p>
        </PolicySection>

        <PolicySection index="9." title="Contact">
          <p>
            Questions about this policy can be raised publicly on the project repository:{' '}
            <a
              href="https://github.com/Shimizu019/cova-vault"
              target="_blank"
              rel="noopener noreferrer"
              className="text-cova-primary hover:text-cova-primaryHover transition-colors break-all"
            >
              github.com/Shimizu019/cova-vault
            </a>
          </p>
        </PolicySection>
      </div>
    </AboutSubLayout>
  );
}
