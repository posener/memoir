// Runs the server on this machine for testing: `node dev.js`, on port 8787, with a database in memory and
// made-up speech and summaries. The app uses it when its page has localStorage 'memoir.server' set to it.
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import worker from './src/index.js';

export function testEnv() {
  const db = new DatabaseSync(':memory:');
  const dir = new URL('./migrations/', import.meta.url);
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(new URL(f, dir), 'utf8'));
  const prepare = (sql, args = []) => ({
    bind: (...a) => prepare(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ results: db.prepare(sql).all(...args) }),
  });
  let heard = 0;
  const asked = []; // what the made-up models were given, for check.js
  return {
    asked,
    DEV_LOGIN: '1',
    GOOGLE_CLIENT_ID: 'test',
    APP: 'http://localhost:8767/',
    DB: { prepare, batch: async list => { const out = []; for (const s of list) out.push(await s.all()); return out; } },
    AI: {
      run: async (model, input) => {
        asked.push(input);
        if (model.includes('whisper')) return { text: ` Spoken part ${++heard}, about lunch with Dana at the harbour.` };
        const said = input.messages.at(-1).content;
        return { choices: [{ message: { content: `In short: ${said.slice(0, 80)}` } }] };
      },
    },
  };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const env = testEnv();
  createServer(async (req, res) => {
    const parts = [];
    for await (const p of req) parts.push(p);
    const r = await worker.fetch(new Request('http://localhost:8787' + req.url, { method: req.method, headers: req.headers, body: parts.length ? Buffer.concat(parts) : undefined }), env);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  }).listen(8787, () => console.log('http://localhost:8787'));
}
