import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { openDatabase } from './database.mjs';
import site from './dist/server/index.js';

const { PORT = '3000', RENDER_EXTERNAL_URL, DATABASE_PATH = ':memory:',
  DISPATCHER_DIGEST, OWNER_TOTP_KEY, ORDER_CONTACT_KEY } = process.env;
const origin = new URL(RENDER_EXTERNAL_URL || 'http://localhost:' + PORT).origin;
if (DATABASE_PATH !== ':memory:' && !ORDER_CONTACT_KEY) {
  throw new Error('Persistent storage requires ORDER_CONTACT_KEY');
}
if (ORDER_CONTACT_KEY && Buffer.from(ORDER_CONTACT_KEY, 'base64').length !== 32) {
  throw new Error('ORDER_CONTACT_KEY must encode 32 bytes');
}
const { adapter } = openDatabase(DATABASE_PATH);
const env = {
  DB: adapter, DISPATCHER_DIGEST, OWNER_TOTP_KEY,
  ORDER_CONTACT_KEY: ORDER_CONTACT_KEY || randomBytes(32).toString('base64')
};

createServer(async (req, res) => {
  try {
    if (!req.url.startsWith('/')) return res.writeHead(400).end();
    const headers = new Headers(req.headers);
    // Ignore any client-supplied Cloudflare identity on this deployment.
    headers.set('cf-connecting-ip', req.socket.remoteAddress || 'shared');
    let body;
    if (req.method === 'POST') {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 24576) return res.writeHead(413).end();
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
    }
    const request = new Request(origin + req.url, { method: req.method, headers, body });
    const response = await site.fetch(request, env);
    const bytes = Buffer.from(await response.arrayBuffer());
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(bytes);
  } catch (error) {
    console.error('HTTP request failed', error.name);
    res.writeHead(500).end();
  }
}).listen(Number(PORT), '0.0.0.0', () => console.log('Listening on port ' + PORT));
