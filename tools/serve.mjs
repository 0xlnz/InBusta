// Server statico minimo, senza dipendenze: node tools/serve.mjs [porta]
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.json':'application/json', '.woff2':'font/woff2', '.wasm':'application/wasm', '.pdf':'application/pdf', '.svg':'image/svg+xml', '.png':'image/png' };
const port = Number(process.argv[2] ?? process.env.PORT ?? 4173);
http.createServer(async (req, res) => {
  try {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(root, rel.endsWith('/') ? rel + 'index.html' : rel);
    if (file !== root && !file.startsWith(root + path.sep)) throw new Error('fuori radice');
    const body = await fs.readFile(file);
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  } catch { res.writeHead(404); res.end('Non trovato'); }
}).listen(port, '127.0.0.1', () => console.log(`In busta: http://localhost:${port}`));
