const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const directory = path.resolve(process.argv[2]);
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
http.createServer((req, res) => {
  let relative;
  try { relative = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
  catch { res.writeHead(400).end(); return; }
  const file = path.resolve(directory, '.' + relative);
  if (file !== directory && !file.startsWith(directory + path.sep)) { res.writeHead(404).end(); return; }
  const target = fs.statSync(file, { throwIfNoEntry: false })?.isFile()
    ? file : path.extname(file) ? undefined : path.join(directory, 'index.html');
  if (!target) { res.writeHead(404).end(); return; }
  const stream = fs.createReadStream(target);
  stream.on('error', () => res.destroy());
  res.writeHead(200, { 'Content-Type': mime[path.extname(target)] ?? 'application/octet-stream' });
  stream.pipe(res);
}).listen(8182, '127.0.0.1');
