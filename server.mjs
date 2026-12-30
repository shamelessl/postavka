// Локальный просмотр без сборки и внешних зависимостей.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const types = {
  'index.html': 'text/html; charset=utf-8', 'style.css': 'text/css; charset=utf-8',
  'app.mjs': 'text/javascript', 'order.mjs': 'text/javascript', 'order.json': 'application/json',
  'blueprint.svg': 'image/svg+xml', 'icons.svg': 'image/svg+xml', 'inter.woff2': 'font/woff2',
  'invoice-demo.pdf': 'application/pdf', 'Inter-OFL.txt': 'text/plain; charset=utf-8',
};
const port = Number(process.env.PORT ?? 4317);
const server = createServer(async (req, res) => {
  const name = req.url.split('?')[0].slice(1) || 'index.html';
  if (!['GET','HEAD'].includes(req.method) || !Object.hasOwn(types, name)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const data = await readFile(new URL('./site/' + name, import.meta.url));
    if (name.endsWith('.pdf')) res.setHeader('Content-Disposition', 'attachment; filename="DEMO-853933.pdf"');
    res.writeHead(200, {
      'Content-Type': types[name], 'Content-Length': data.length,
      'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(port, '127.0.0.1', () => console.log('Кабинет покупателя   http://127.0.0.1:' + server.address().port));
