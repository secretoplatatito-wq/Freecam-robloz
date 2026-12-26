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
    test: 'Live RobloxPlayerBeta.exe unsupported detection',
    suite: 'Manual Windows QA',
    status: 'Requires live Windows',
    notes: 'Confirms UNSUPPORTED ENVIRONMENT with zero injection.',
  },
];

export function BuildQaView() {
  const [workflowYaml, setWorkflowYaml] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/repo/file?path=.github/workflows/build.yml')
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data: { content: string }) => setWorkflowYaml(data.content))
      .catch(() => setWorkflowYaml('Unable to load .github/workflows/build.yml.'));
  }, []);

  const copyCommands = async () => {
    const cmds = [
      'unzip Freecam-Bridge-v1.0.0-source.zip',
      'cd Freecam-Bridge',
      'git init && git add . && git commit -m "Initial Freecam Bridge v1.0.0"',
      'git remote add origin https://github.com/<your-user>/Freecam-Bridge.git',
      'git branch -M main && git push -u origin main',
      'git tag v1.0.0 && git push origin v1.0.0',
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
          This workspace does not have GitHub credentials or a .NET 10 Windows compiler, so no fake executable or forged release URL is provided. Push the generated repository to GitHub to trigger the real Windows x64 build, xUnit suite, and single-file self-contained release artifact.
        </p>
      </div>

      {/* Step-by-step release commands */}
      <section className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[var(--fb-accent)]" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-[var(--fb-text)]">
              Trigger Automated Windows x64 Release on GitHub
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void copyCommands()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--fb-border)] px-3 py-1.5 text-xs font-medium text-[var(--fb-text)] hover:bg-[var(--fb-surface-hover)] cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy commands'}
          </button>
        </div>

        <pre className="overflow-x-auto rounded-lg border border-[var(--fb-border)] bg-[var(--fb-canvas)] p-4 font-mono text-xs leading-relaxed text-[var(--fb-text)]">
{`unzip Freecam-Bridge-v1.0.0-source.zip
cd Freecam-Bridge
git init && git add . && git commit -m "Initial Freecam Bridge v1.0.0"
git remote add origin https://github.com/<your-user>/Freecam-Bridge.git
git branch -M main && git push -u origin main
git tag v1.0.0 && git push origin v1.0.0`}
        </pre>

        <p className="text-xs text-[var(--fb-muted)]">
          Pushing <code className="font-mono text-[var(--fb-text)]">v1.0.0</code> produces{' '}
          <code className="font-mono text-[var(--fb-text)]">FreecamBridge.exe</code> (self-contained, single-file, win-x64) and{' '}
          <code className="font-mono text-[var(--fb-text)]">FreecamBridge.exe.sha256</code> as both a workflow artifact and a GitHub Release download.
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
        <h2 className="font-display text-sm font-semibold text-[var(--fb-text)]">
          .github/workflows/build.yml
        </h2>
        <pre className="max-h-[420px] overflow-auto rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-4 font-mono text-[12px] leading-relaxed text-[var(--fb-text)]">
          <code>{workflowYaml}</code>
        </pre>
      </section>
    </div>
  );
}
