import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const contentDir = path.resolve(__dirname, '../rock-content');
const audioDir = path.resolve(contentDir, 'audio');
const basePath = process.env.VITE_BASE || '/rock/';
const audioPrefix = `${basePath.replace(/\/+$/, '')}/audio/`;
const apiBasePath = `${basePath.replace(/\/+$/, '')}/api` || '/api';
const apiProxy = {
  target: 'http://127.0.0.1:8784',
  changeOrigin: true,
};
const proxyRoutes: Record<string, typeof apiProxy & { rewrite?: (path: string) => string }> = {
  '/api': apiProxy,
};
if (apiBasePath !== '/api') {
  proxyRoutes[apiBasePath] = { ...apiProxy, rewrite: (path) => path.replace(apiBasePath, '/api') };
}

function serveRockAudioPlugin(): Plugin {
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

    let decodedName: string;
    const rawAudioTail = pathname.startsWith(audioPrefix)
      ? pathname.slice(audioPrefix.length)
      : pathname.slice('/audio/'.length);
    try {
      decodedName = decodeURIComponent(rawAudioTail);
    } catch {
      res.statusCode = 400;
      res.end('Bad Request');
      return;
    }

    // Strict filename check: no subdirectories or path traversal
    const safeName = path.basename(decodedName);
    if (!safeName || safeName !== decodedName || safeName.startsWith('.')) {
      res.statusCode = 400;
      res.end('Invalid audio path');
      return;
    }

    const filePath = path.join(audioDir, safeName);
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
    const contentType = safeName.endsWith('.mp3')
      ? 'audio/mpeg'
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
    name: 'rock-serve-audio',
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
      if (!fs.existsSync(audioDir)) return;
      const targetAudioDir = path.join(outDir, 'audio');
      fs.mkdirSync(targetAudioDir, { recursive: true });
      for (const entry of fs.readdirSync(audioDir)) {
        if (!entry.endsWith('.mp3')) continue;
        fs.copyFileSync(path.join(audioDir, entry), path.join(targetAudioDir, entry));
      }
    },
  };
}

export default defineConfig({
  base: basePath,
  plugins: [serveRockAudioPlugin()],
  build: {
    outDir: path.resolve(__dirname, '../web/rock'),
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    strictPort: false,
    fs: {
      allow: [__dirname, contentDir],
    },
    proxy: proxyRoutes,
  },
  preview: {
    port: 4173,
    strictPort: false,
    proxy: proxyRoutes,
  },
});
