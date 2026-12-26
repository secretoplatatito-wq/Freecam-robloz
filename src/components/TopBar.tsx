import { Download } from 'lucide-react';

export type ActiveTab = 'dashboard' | 'repo' | 'build' | 'settings';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'repo', label: 'Source Repo' },
  { id: 'build', label: 'Build & QA' },
  { id: 'settings', label: 'Settings' },
];

export function TopBar({ activeTab, onSelectTab }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--fb-border)] bg-[var(--fb-canvas)]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-3 sm:px-6 sm:py-4 md:gap-8">
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className="font-display text-lg font-semibold tracking-tight text-[var(--fb-text)] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fb-accent)] rounded"
        >
          Freecam Bridge
        </button>

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fb-accent)] rounded ${
                  isActive
                    ? 'text-[var(--fb-text)]'
                    : 'text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[var(--fb-accent)]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <a
          href="/api/repo/archive"
          download="Freecam-Bridge-v1.0.0-source.zip"
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--fb-accent)] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[var(--fb-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fb-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--fb-canvas)] sm:px-4"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download ZIP
        </a>
      </div>

      {/* Mobile navigation strip */}
      <nav
        aria-label="Mobile"
        className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-[var(--fb-border)] px-3 py-1.5 text-xs font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`rounded-md px-3 py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[var(--fb-accent)]/15 text-[var(--fb-accent)]'
                  : 'text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
