import { useEffect, useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';

interface QaRow {
  test: string;
  suite: string;
  status: string;
  notes: string;
}

const QA_MATRIX: QaRow[] = [
  {
    test: '6-state Roblox & controller status resolution',
    suite: 'Node unit test + xUnit',
    status: 'Verified in workspace',
    notes: 'Mirrored in src/lib/bridgeProtocol.test.ts and RobloxProcessStateTests.cs.',
  },
  {
    test: 'Settings sanitization & invalid value clamping',
    suite: 'Node unit test + xUnit',
    status: 'Verified in workspace',
    notes: 'Rejects invalid hotkeys, ports outside 1024-65535, and extreme speeds.',
  },
  {
    test: 'Protocol JSON version & required-field validation',
    suite: 'Node unit test + xUnit',
    status: 'Verified in workspace',
    notes: 'Live validator also exposed at POST /api/protocol/validate.',
  },
  {
    test: 'Confirmation-enforced toggle (no false-positive enable)',
    suite: 'Node unit test + xUnit',
    status: 'Verified in workspace',
    notes: 'Blocks state flip on disconnected controller, timeout, or error ACK.',
  },
  {
    test: 'RFC 6455 Sec-WebSocket-Accept key computation',
    suite: 'xUnit (GitHub Actions)',
    status: 'Pending Windows CI run',
    notes: 'Runs automatically on windows-latest with .NET 10 SDK.',
  },
  {
    test: 'Corrupt settings.json backup & recovery',
    suite: 'xUnit (GitHub Actions)',
    status: 'Pending Windows CI run',
    notes: 'Creates .corrupt-*.bak backup before restoring defaults.',
  },
  {
    test: 'Live Roblox Studio plugin handshake & camera restore',
    suite: 'Manual Windows QA',
    status: 'Requires live Studio',
    notes: 'Full steps documented in Tests/MANUAL_TEST_CHECKLIST.md.',
  },
  {
    test: 'Live RobloxPlayerBeta.exe unsupported detection & Keyboard Relay',
    suite: 'Manual Windows QA',
    status: 'Requires live Windows',
    notes: 'Confirms UNSUPPORTED ENVIRONMENT, Send Shift + P / Send P relay, and zero injection.',
  },
];

export function BuildQaView() {
  const [workflowSource, setWorkflowSource] = useState<'root' | 'standalone'>('root');
  const [workflowYaml, setWorkflowYaml] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const endpoint =
      workflowSource === 'root'
        ? '/api/github/workflow'
        : '/api/repo/file?path=.github/workflows/build.yml';

    fetch(endpoint)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data: { content: string }) => setWorkflowYaml(data.content))
      .catch(() => setWorkflowYaml('Unable to load workflow file.'));
  }, [workflowSource]);

  const copyCommands = async () => {
    const cmds = [
      'git tag v1.0.0',
      'git push origin v1.0.0',
    ].join('\n');
    try {
      await navigator.clipboard.writeText(cmds);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure.
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[var(--fb-border)] pb-5">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--fb-text)]">
          GitHub Actions Build &amp; Verification Matrix
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm text-[var(--fb-muted)]">
          Root-level GitHub Actions workflows (<code className="font-mono text-[var(--fb-text)]">.github/workflows/build.yml</code> and <code className="font-mono text-[var(--fb-text)]">workbench-ci.yml</code>) are ready so pushing this repository directly to GitHub builds, tests, and releases <code className="font-mono text-[var(--fb-text)]">FreecamBridge.exe</code> automatically. The standalone ZIP also ships its own root workflow.
        </p>
      </div>

      {/* Step-by-step release commands */}
      <section className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[var(--fb-accent)]" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-[var(--fb-text)]">
              Publish a Windows x64 Release on GitHub
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void copyCommands()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--fb-border)] px-3 py-1.5 text-xs font-medium text-[var(--fb-text)] hover:bg-[var(--fb-surface-hover)] cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy tag commands'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--fb-text)]">Option 1 — Push a version tag</p>
            <pre className="overflow-x-auto rounded-lg border border-[var(--fb-border)] bg-[var(--fb-canvas)] p-3.5 font-mono text-xs leading-relaxed text-[var(--fb-text)]">
{`git tag v1.0.0
git push origin v1.0.0`}
            </pre>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--fb-text)]">Option 2 — Run from GitHub Actions UI</p>
            <p className="rounded-lg border border-[var(--fb-border)] bg-[var(--fb-canvas)] p-3.5 text-xs leading-relaxed text-[var(--fb-muted)]">
              Open <strong className="text-[var(--fb-text)]">Actions → Build &amp; Release Freecam Bridge → Run workflow</strong>, enter version <code className="font-mono text-[var(--fb-text)]">1.0.0</code>, and check <strong className="text-[var(--fb-text)]">Create or update a GitHub Release</strong>.
            </p>
          </div>
        </div>

        <p className="text-xs text-[var(--fb-muted)]">
          Both options publish{' '}
          <code className="font-mono text-[var(--fb-text)]">FreecamBridge.exe</code> (self-contained single-file, win-x64),{' '}
          <code className="font-mono text-[var(--fb-text)]">FreecamBridge.exe.sha256</code>, and{' '}
          <code className="font-mono text-[var(--fb-text)]">RobloxController-Luau.zip</code> using <code className="font-mono text-[var(--fb-text)]">Freecam-Bridge/RELEASE.md</code> as the release notes.
        </p>
      </section>

      {/* QA Matrix */}
      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold text-[var(--fb-text)]">
          Verification Status Matrix
        </h2>
        <div className="overflow-x-auto rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--fb-border)] text-[var(--fb-muted)]">
              <tr>
                <th className="px-4 py-3 font-medium">Check</th>
                <th className="px-4 py-3 font-medium">Suite</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--fb-border)]">
              {QA_MATRIX.map((row) => (
                <tr key={row.test} className="hover:bg-[var(--fb-surface-hover)]/60">
                  <td className="px-4 py-3 font-medium text-[var(--fb-text)]">{row.test}</td>
                  <td className="px-4 py-3 text-[var(--fb-muted)] whitespace-nowrap">{row.suite}</td>
                  <td
                    className={`px-4 py-3 font-medium whitespace-nowrap ${
                      row.status === 'Verified in workspace'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {row.status}
                  </td>
                  <td className="px-4 py-3 text-[var(--fb-muted)]">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Workflow YAML */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-[var(--fb-text)]">
            {workflowSource === 'root'
              ? '.github/workflows/build.yml (Repository Root)'
              : 'Freecam-Bridge/.github/workflows/build.yml (Standalone ZIP)'}
          </h2>
          <div className="flex items-center gap-1 rounded-lg border border-[var(--fb-border)] bg-[var(--fb-surface)] p-1">
            <button
              type="button"
              onClick={() => setWorkflowSource('root')}
              className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                workflowSource === 'root'
                  ? 'bg-[var(--fb-accent)] text-white'
                  : 'text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
              }`}
            >
              Root Repo
            </button>
            <button
              type="button"
              onClick={() => setWorkflowSource('standalone')}
              className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                workflowSource === 'standalone'
                  ? 'bg-[var(--fb-accent)] text-white'
                  : 'text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
              }`}
            >
              Standalone ZIP
            </button>
          </div>
        </div>
        <pre className="max-h-[420px] overflow-auto rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-4 font-mono text-[12px] leading-relaxed text-[var(--fb-text)]">
          <code>{workflowYaml}</code>
        </pre>
      </section>
    </div>
  );
}
