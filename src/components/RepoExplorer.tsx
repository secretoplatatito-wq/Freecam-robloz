import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, Search } from 'lucide-react';

export interface RepoFileMeta {
  path: string;
  size: number;
  lines: number;
  language: string;
}

interface RepoExplorerProps {
  files: RepoFileMeta[];
  totalBytes: number;
  loading: boolean;
  error: string | null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function RepoExplorer({ files, totalBytes, loading, error }: RepoExplorerProps) {
  const [query, setQuery] = useState('');
  const [selectedPath, setSelectedPath] = useState<string>(
    'FreecamBridge/Communication/WebSocketBridgeServer.cs'
  );
  const [fileContent, setFileContent] = useState<string>('');
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.path.toLowerCase().includes(q));
  }, [files, query]);

  useEffect(() => {
    if (files.length > 0 && !files.some((f) => f.path === selectedPath)) {
      setSelectedPath(files[0].path);
    }
  }, [files, selectedPath]);

  useEffect(() => {
    if (!selectedPath) return;
    let cancelled = false;
    setFileLoading(true);
    setFileError(null);
    fetch(`/api/repo/file?path=${encodeURIComponent(selectedPath)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load file contents.');
        return (await res.json()) as { content: string };
      })
      .then((data) => {
        if (!cancelled) setFileContent(data.content);
      })
      .catch((err) => {
        if (!cancelled) setFileError(err instanceof Error ? err.message : 'Load error.');
      })
      .finally(() => {
        if (!cancelled) setFileLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPath]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fileContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted frames.
    }
  };

  const activeMeta = files.find((f) => f.path === selectedPath);
  const lines = useMemo(() => fileContent.split(/\r?\n/), [fileContent]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-[var(--fb-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--fb-text)]">
            Freecam-Bridge Repository
          </h1>
          <p className="mt-1 text-xs text-[var(--fb-muted)] tabular-nums">
            {files.length} files · {formatBytes(totalBytes)} total · C#/.NET 10 WPF + Luau + xUnit + GitHub Actions
          </p>
        </div>

        <a
          href="/api/repo/archive"
          download="Freecam-Bridge-v1.0.0-source.zip"
          className="inline-flex items-center gap-2 self-start rounded-lg border border-[var(--fb-border)] bg-[var(--fb-surface)] px-4 py-2 text-xs font-medium text-[var(--fb-text)] hover:bg-[var(--fb-surface-hover)] transition-colors whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download Full Archive (.zip)
        </a>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-500">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[310px_minmax(0,1fr)]">
        {/* File List Sidebar */}
        <aside className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-3 flex flex-col max-h-[640px]">
          <div className="relative mb-3">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fb-muted)]"
              aria-hidden="true"
            />
            <label htmlFor="repo-search" className="sr-only">
              Filter repository files
            </label>
            <input
              id="repo-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter files..."
              className="w-full rounded-lg border border-[var(--fb-border)] bg-[var(--fb-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--fb-text)] placeholder:text-[var(--fb-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fb-accent)]"
            />
          </div>

          <div className="flex-1 overflow-y-auto space-y-0.5 pr-1">
            {loading ? (
              <p className="p-3 text-xs text-[var(--fb-muted)]">Loading repository files...</p>
            ) : filtered.length === 0 ? (
              <p className="p-3 text-xs text-[var(--fb-muted)]">No files match &ldquo;{query}&rdquo;.</p>
            ) : (
              filtered.map((file) => {
                const isSelected = file.path === selectedPath;
                const lastSlash = file.path.lastIndexOf('/');
                const fileName = lastSlash >= 0 ? file.path.slice(lastSlash + 1) : file.path;
                const dirName = lastSlash >= 0 ? file.path.slice(0, lastSlash) : 'root';
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    title={file.path}
                    className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--fb-accent)]/15 text-[var(--fb-accent)] font-medium'
                        : 'text-[var(--fb-muted)] hover:bg-[var(--fb-surface-hover)] hover:text-[var(--fb-text)]'
                    }`}
                  >
                    <FileCode2 className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-[11.5px] leading-tight">
                        {fileName}
                      </span>
                      <span className="block truncate text-[10.5px] opacity-65 mt-0.5 font-normal">
                        {dirName}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Code Viewer */}
        <section className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] flex flex-col max-h-[640px] min-w-0">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--fb-border)] px-4 py-3">
            <div className="min-w-0">
              <p className="truncate font-mono text-xs font-medium text-[var(--fb-text)]">
                {selectedPath}
              </p>
              {activeMeta && (
                <p className="text-[11px] text-[var(--fb-muted)] tabular-nums">
                  {activeMeta.lines} lines · {formatBytes(activeMeta.size)} · {activeMeta.language}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={!fileContent || fileLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--fb-border)] px-3 py-1.5 text-xs font-medium text-[var(--fb-text)] hover:bg-[var(--fb-surface-hover)] disabled:opacity-40 cursor-pointer shrink-0 whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </div>

          <div className="flex-1 overflow-auto bg-[var(--fb-canvas)] p-4 rounded-b-xl">
            {fileLoading ? (
              <p className="text-xs text-[var(--fb-muted)]">Reading file...</p>
            ) : fileError ? (
              <p className="text-xs text-rose-500">{fileError}</p>
            ) : (
              <pre className="font-mono text-[12px] leading-[1.6] text-[var(--fb-text)]">
                <code>
                  {lines.map((line, index) => (
                    <div key={index} className="flex">
                      <span className="mr-4 inline-block w-9 shrink-0 select-none text-right text-[var(--fb-muted)]/60 tabular-nums">
                        {index + 1}
                      </span>
                      <span className="whitespace-pre">{line || ' '}</span>
                    </div>
                  ))}
                </code>
              </pre>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
