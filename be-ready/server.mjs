import { createServer } from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const port = Number(process.env.PORT || 4183);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid PORT');
const types = {
  html: 'text/html', css: 'text/css', mjs: 'text/javascript', js: 'text/javascript',
  webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png',
  wasm: 'application/wasm', traineddata: 'application/octet-stream'
};

// Take an immutable snapshot at startup. Serve only flat public assets, never links.
const root = new URL('./public/', import.meta.url);
const assets = new Map();
const digest = createHash('sha256');
for (const f of readdirSync(root, {withFileTypes: true}).sort((a,b) => a.name.localeCompare(b.name))) {
  if (!f.isFile() || !/^[a-zA-Z0-9_-]+\.[a-z]+$/.test(f.name)) continue;
  const type = types[f.name.split('.')[1]];
  if (!type) continue;
  const bytes = readFileSync(new URL(f.name, root));
  digest.update(f.name).update(bytes);
  assets.set('/'+f.name, { type, bytes });
}
const worker = readFileSync(new URL('./worker.js', import.meta.url),'utf8');
const version = digest.update(worker).digest('hex').slice(0,20);
const config = JSON.stringify({version, paths:[...assets.keys()]});
assets.set('/sw.js', {type:types.js, bytes:'const build = '+config+';\n'+worker});
const hosts = new Set(['127.0.0.1:'+port,'localhost:'+port]);
const policy = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' blob: data:",
  "font-src 'self'", "connect-src 'self'", "worker-src 'self'", "manifest-src 'self'",
  "frame-ancestors 'none'", "form-action 'none'", "base-uri 'none'", "object-src 'none'"
].join('; ');
const server = createServer((req, res) => {
  res.setHeader('Content-Security-Policy',policy);
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Cache-Control','no-cache');
  if (!hosts.has(req.headers.host)) return res.writeHead(403).end();
  if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405,{Allow:'GET, HEAD'}).end();
  const route = req.url.split('?')[0];
  const file = assets.get(route === '/' ? '/index.html' : route);
  if (!file) return res.writeHead(404).end();
  // Only the isolated screenshot reader may instantiate WebAssembly.
  if (route === '/reader-worker.js')
    res.setHeader('Content-Security-Policy',policy.replace("script-src 'self'","script-src 'self' 'wasm-unsafe-eval'"));
  res.setHeader('Content-Type',file.type + (file.type.startsWith('text/') ? '; charset=utf-8' : ''));
  res.writeHead(200).end(req.method === 'HEAD' ? undefined : file.bytes);
});
server.listen(port, '127.0.0.1', () => console.log('Be Ready · http://127.0.0.1:'+port+'/'));
