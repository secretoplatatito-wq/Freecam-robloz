import { useEffect, useState } from 'react';
import { BuildQaView } from './components/BuildQaView';
import { CompanionDashboard } from './components/CompanionDashboard';
import { RepoExplorer, type RepoFileMeta } from './components/RepoExplorer';
import { SettingsView } from './components/SettingsView';
import { type ActiveTab, TopBar } from './components/TopBar';
import {
  type CompanionSettings,
  DEFAULT_SETTINGS,
  sanitizeSettings,
} from './lib/bridgeProtocol';

const STORAGE_KEY = 'freecam-bridge.settings.v1';

function loadSavedSettings(): CompanionSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return sanitizeSettings(JSON.parse(raw) as Partial<CompanionSettings>);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [settings, setSettings] = useState<CompanionSettings>(() => loadSavedSettings());
  const [repoFiles, setRepoFiles] = useState<RepoFileMeta[]>([]);
  const [repoTotalBytes, setRepoTotalBytes] = useState(0);
  const [repoLoading, setRepoLoading] = useState(true);
  const [repoError, setRepoError] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'high-contrast');
    if (settings.theme === 'CharcoalDark') {
      root.classList.add('dark');
    } else if (settings.theme === 'ObsidianHighContrast') {
      root.classList.add('dark', 'high-contrast');
    }
  }, [settings.theme]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/repo/tree')
      .then(async (res) => {
        if (!res.ok) throw new Error('Could not read repository tree.');
        return (await res.json()) as {
          files: RepoFileMeta[];
          totalBytes: number;
        };
      })
      .then((data) => {
        if (!cancelled) {
          setRepoFiles(data.files);
          setRepoTotalBytes(data.totalBytes);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRepoError(err instanceof Error ? err.message : 'Failed to load repository.');
        }
      })
      .finally(() => {
        if (!cancelled) setRepoLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveSettings = (next: CompanionSettings) => {
    const clean = sanitizeSettings(next);
    setSettings(clean);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // Ignore storage quota restrictions.
    }
  };

  const handleUpdateSpeed = (speed: number) => {
    handleSaveSettings({ ...settings, movementSpeed: speed });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--fb-canvas)] text-[var(--fb-text)]">
      <TopBar activeTab={activeTab} onSelectTab={setActiveTab} />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-6 py-8">
        {activeTab === 'dashboard' && (
          <CompanionDashboard
            settings={settings}
            onUpdateSpeed={handleUpdateSpeed}
            onNavigateRepo={() => setActiveTab('repo')}
            onNavigateBuild={() => setActiveTab('build')}
            repoSummary={
              repoFiles.length > 0
                ? { fileCount: repoFiles.length, totalBytes: repoTotalBytes }
                : null
            }
          />
        )}

        {activeTab === 'repo' && (
          <RepoExplorer
            files={repoFiles}
            totalBytes={repoTotalBytes}
            loading={repoLoading}
            error={repoError}
          />
        )}

        {activeTab === 'build' && <BuildQaView />}

        {activeTab === 'settings' && (
          <SettingsView settings={settings} onSave={handleSaveSettings} />
        )}
      </main>

      <footer className="border-t border-[var(--fb-border)] py-5">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 text-xs text-[var(--fb-muted)]">
          <span>Freecam Bridge v1.0.0 · .NET 10 WPF · Release win-x64 · MIT License</span>
          <a
            href="/api/repo/archive"
            download="Freecam-Bridge-v1.0.0-source.zip"
            className="hover:text-[var(--fb-text)] transition-colors"
          >
            Download Source Archive
          </a>
        </div>
      </footer>
    </div>
  );
}
