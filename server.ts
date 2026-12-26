import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { buildZipBuffer, type ZipEntry } from './server/zip';
import { validateBridgeMessage } from './src/lib/bridgeProtocol';

const PORT = Number(process.env.PORT ?? 3000);
const REPO_ROOT = path.resolve(process.cwd(), 'Freecam-Bridge');

interface RepoFileEntry {
  path: string;
  size: number;
  lines: number;
  language: string;
}

function detectLanguage(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.cs')) return 'csharp';
  if (lower.endsWith('.csproj') || lower.endsWith('.xaml')) return 'xml';
  if (lower.endsWith('.lua')) return 'lua';
  if (lower.endsWith('.yml') || lower.endsWith('.yaml')) return 'yaml';
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.sln')) return 'text';
  return 'text';
}

function collectRepoFiles(dir: string, baseDir: string = dir): RepoFileEntry[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: RepoFileEntry[] = [];

  for (const entry of entries) {
    if (entry.name === 'bin' || entry.name === 'obj' || entry.name === '.git') {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectRepoFiles(fullPath, baseDir));
    } else if (entry.isFile()) {
      const stat = fs.statSync(fullPath);
      const rel = path.relative(baseDir, fullPath).replace(/\\/g, '/');
      const content = fs.readFileSync(fullPath, 'utf8');
      results.push({
        path: rel,
        size: stat.size,
        lines: content.split(/\r?\n/).length,
        language: detectLanguage(rel),
      });
    }
  }

  return results.sort((a, b) => a.path.localeCompare(b.path));
}

function resolveSafeRepoPath(relativePath: string): string | null {
  if (!relativePath || relativePath.includes('\0') || path.isAbsolute(relativePath)) {
    return null;
  }
  const normalized = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const resolved = path.resolve(REPO_ROOT, normalized);
  if (!resolved.startsWith(REPO_ROOT + path.sep)) {
    return null;
  }
  return resolved;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', repoPresent: fs.existsSync(REPO_ROOT) });
  });

  app.get('/api/github/workflow', (_req: Request, res: Response) => {
    const rootWorkflowPath = path.resolve(process.cwd(), '.github', 'workflows', 'build.yml');
    if (!fs.existsSync(rootWorkflowPath)) {
      res.status(404).json({ error: 'Root workflow file not found.' });
      return;
    }
    try {
      res.json({
        path: '.github/workflows/build.yml',
        content: fs.readFileSync(rootWorkflowPath, 'utf8'),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed reading workflow.' });
    }
  });

  app.get('/api/repo/tree', (_req: Request, res: Response) => {
    try {
      const files = collectRepoFiles(REPO_ROOT);
      const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
      res.json({ rootName: 'Freecam-Bridge', fileCount: files.length, totalBytes, files });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed reading repository tree.' });
    }
  });

  app.get('/api/repo/file', (req: Request, res: Response) => {
    const rel = typeof req.query.path === 'string' ? req.query.path : '';
    const resolved = resolveSafeRepoPath(rel);
    if (!resolved || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    try {
      const content = fs.readFileSync(resolved, 'utf8');
      const stats = fs.statSync(resolved);
      res.json({
        path: path.relative(REPO_ROOT, resolved).replace(/\\/g, '/'),
        language: detectLanguage(resolved),
        size: stats.size,
        lines: content.split(/\r?\n/).length,
        content,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed reading file.' });
    }
  });

  app.get('/api/repo/archive', (_req: Request, res: Response) => {
    try {
      const files = collectRepoFiles(REPO_ROOT);
      const entries: ZipEntry[] = files.map((file) => {
        const resolved = resolveSafeRepoPath(file.path)!;
        return {
          name: `Freecam-Bridge/${file.path}`,
          data: fs.readFileSync(resolved),
        };
      });
      const zipBuffer = buildZipBuffer(entries);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="Freecam-Bridge-v1.0.0-source.zip"');
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.end(zipBuffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed generating archive.' });
    }
  });

  app.post('/api/protocol/validate', (req: Request, res: Response) => {
    const raw = typeof req.body?.raw === 'string' ? req.body.raw : JSON.stringify(req.body ?? {});
    const result = validateBridgeMessage(raw);
    res.status(result.ok ? 200 : 400).json(result);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Freecam Bridge workbench listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
