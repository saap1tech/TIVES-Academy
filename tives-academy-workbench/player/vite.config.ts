import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const contentDir = path.resolve(__dirname, '../content');
const designDir = path.resolve(__dirname, '../design');
const audioDir = path.resolve(contentDir, 'audio');
const basePath = process.env.VITE_BASE || '/';
const audioPrefix = `${basePath.replace(/\/+$/, '')}/audio/`;

function resolveSafeAudioPath(rawTail: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawTail);
  } catch {
    return null;
  }

  // Allow either `<locale>/<file>.mp3` or `<file>.mp3`, blocking traversal and dotfiles
  const segments = decoded.split('/').filter(Boolean);
  if (segments.length === 0 || segments.length > 2) return null;
  for (const seg of segments) {
    if (seg === '.' || seg === '..' || seg.startsWith('.') || seg.includes('\\')) {
      return null;
    }
    if (!/^[a-z0-9][a-z0-9._-]{0,95}$/i.test(seg)) return null;
  }

  const candidate = path.resolve(audioDir, ...segments);
  if (!candidate.startsWith(audioDir + path.sep)) return null;
  return candidate;
}

function copyAudioTree(srcDir: string, dstDir: string): void {
  if (!fs.existsSync(srcDir)) return;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyAudioTree(srcPath, dstPath);
    } else if (entry.isFile() && /\.(mp3|ogg|wav|m4a)$/i.test(entry.name)) {
      fs.mkdirSync(dstDir, { recursive: true });
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function serveAcademyAudioPlugin(): Plugin {
  const middleware = (
    req: import('node:http').IncomingMessage,
    res: import('node:http').ServerResponse,
    next: () => void
  ) => {
    const rawUrl = req.url || '';
    const pathname = rawUrl.split('?')[0];
    if (!pathname.startsWith('/audio/') && !pathname.startsWith(audioPrefix)) {
      next();
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405;
      res.end('Method Not Allowed');
      return;
    }

    const rawAudioTail = pathname.startsWith(audioPrefix)
      ? pathname.slice(audioPrefix.length)
      : pathname.slice('/audio/'.length);

    const filePath = resolveSafeAudioPath(rawAudioTail);
    if (!filePath) {
      res.statusCode = 400;
      res.end('Invalid audio path');
      return;
    }

    let stat: fs.Stats;
    try {
      stat = fs.statSync(filePath);
      if (!stat.isFile()) {
        res.statusCode = 404;
        res.end('Not Found');
        return;
      }
    } catch {
      res.statusCode = 404;
      res.end('Not Found');
      return;
    }

    const totalSize = stat.size;
    const ext = path.extname(filePath).toLowerCase();
    const contentType =
      ext === '.mp3'
        ? 'audio/mpeg'
        : ext === '.ogg'
          ? 'audio/ogg'
          : ext === '.wav'
            ? 'audio/wav'
            : ext === '.m4a'
              ? 'audio/mp4'
              : 'application/octet-stream';
    const rangeHeader = req.headers.range;

    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const [rawStart, rawEnd] = rangeHeader.replace(/^bytes=/, '').split('-');
      const start = rawStart ? Number.parseInt(rawStart, 10) : 0;
      const end = rawEnd ? Number.parseInt(rawEnd, 10) : totalSize - 1;

      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start < 0 ||
        end >= totalSize ||
        start > end
      ) {
        res.writeHead(416, {
          'Content-Range': `bytes */${totalSize}`,
        });
        res.end();
        return;
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Type': contentType,
        'Content-Length': chunkSize,
        'Content-Range': `bytes ${start}-${end}/${totalSize}`,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache',
      });

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': totalSize,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    fs.createReadStream(filePath).pipe(res);
  };

  let outDir = path.resolve(__dirname, 'dist');

  return {
    name: 'tives-academy-serve-audio',
    configResolved(resolved) {
      outDir = path.resolve(resolved.root, resolved.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
    closeBundle() {
      copyAudioTree(audioDir, path.join(outDir, 'audio'));
    },
  };
}

export default defineConfig({
  base: basePath,
  plugins: [serveAcademyAudioPlugin()],
  server: {
    port: 5173,
    strictPort: false,
    fs: {
      allow: [__dirname, contentDir, designDir],
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4173,
    strictPort: false,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
});
