'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

function waitFor(check, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      try {
        const value = check();
        if (value) { resolve(value); return; }
      } catch (error) { reject(error); return; }
      if (Date.now() - started > timeoutMs) { reject(new Error('Таймаут ожидания')); return; }
      setTimeout(tick, 40);
    };
    tick();
  });
}

test('Telegram-бот: пересылка, ответ владельца, ИИ в режиме занят', async () => {
  const calls = { telegram: [], ai: [] };
  const updates = [
    { update_id: 1, message: { message_id: 10, chat: { id: 1001, type: 'private' }, from: { id: 1001, is_bot: false, first_name: 'Owner' }, text: '/busy' } },
    { update_id: 2, message: { message_id: 20, chat: { id: 2002, type: 'private' }, from: { id: 2002, is_bot: false, first_name: 'Client', username: 'client' }, text: 'Сколько стоит сайт?' } },
    { update_id: 3, message: { message_id: 30, chat: { id: 1001, type: 'private' }, from: { id: 1001, is_bot: false, first_name: 'Owner' }, text: 'Сделаю сайт за 4000', reply_to_message: { message_id: 700 } } },
    { update_id: 4, message: { message_id: 40, chat: { id: 1001, type: 'private' }, from: { id: 1001, is_bot: false, first_name: 'Owner' }, text: '/busy off' } },
    { update_id: 5, message: { message_id: 50, chat: { id: 2002, type: 'private' }, from: { id: 2002, is_bot: false, first_name: 'Client', username: 'client' }, text: 'Ещё вопрос' } },
  ];
  let queue = updates.slice();
  let nextMessageId = 900;
  let server;

  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      let data = {};
      try { data = body ? JSON.parse(body) : {}; } catch { /* ignore */ }
      const send = (obj) => {
        const raw = JSON.stringify(obj);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(raw);
      };
      if (req.url === '/chat/completions') {
        calls.ai.push(data);
        const raw = JSON.stringify({
          choices: [{ message: { role: 'assistant', content: 'Здравствуйте! Сайт-визитка стоит от 3500 ₽. Опишите задачу, DreamX8801 ответит позже.' } }],
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(raw);
        return;
      }
      if (req.url === '/botTEST_TOKEN/getUpdates') {
        const batch = queue.splice(0, queue.length);
        if (!batch.length) {
          setTimeout(() => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, result: [] }));
          }, 80);
          return;
        }
        send({ ok: true, result: batch });
        return;
      }
      calls.telegram.push({ method: req.url.split('/').pop(), data });
      if (req.url.endsWith('/getUpdates')) { send({ ok: true, result: [] }); return; }
      if (req.url.endsWith('/forwardMessage')) { send({ ok: true, result: { message_id: 700 + calls.telegram.filter((c) => c.method === 'forwardMessage').length - 1 } }); return; }
      send({ ok: true, result: { message_id: nextMessageId++ } });
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dreamx-bot-test-'));

  const child = spawn(process.execPath, [path.join(__dirname, '..', 'bot.js')], {
    env: {
      ...process.env,
      BOT_TOKEN: 'TEST_TOKEN',
      OWNER_CHAT_ID: '1001',
      TELEGRAM_API_BASE: base,
      AI_API_URL: `${base}/chat/completions`,
      AI_API_KEY: 'test-key',
      AI_MODEL: 'test-model',
      DATA_DIR: dataDir,
      BOT_POLL_TIMEOUT: '1',
      BOT_RETRY_MS: '150',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk; });

  try {
    await waitFor(() => calls.telegram.some((c) => c.method === 'copyMessage') && calls.telegram.filter((c) => c.method === 'sendMessage').length >= 5);
    await new Promise((resolve) => setTimeout(resolve, 150));

    const sent = calls.telegram.filter((c) => c.method === 'sendMessage').map((c) => c.data);
    const forwards = calls.telegram.filter((c) => c.method === 'forwardMessage').map((c) => c.data);
    const copies = calls.telegram.filter((c) => c.method === 'copyMessage').map((c) => c.data);

    assert.equal(calls.ai.length, 1, 'ИИ должен ответить один раз — на первое сообщение в режиме занят');
    assert.match(calls.ai[0].messages[0].content, /DreamX8801/);
    assert.equal(forwards.length, 2);
    assert.equal(forwards[0].chat_id, '1001');
    assert.equal(forwards[0].from_chat_id, 2002);
    assert.equal(forwards[0].message_id, 20);
    assert.equal(copies.length, 1);
    assert.equal(String(copies[0].chat_id), '2002');
    assert.equal(String(copies[0].from_chat_id), '1001');
    assert.equal(copies[0].message_id, 30);

    const ownerMessages = sent.filter((m) => String(m.chat_id) === '1001').map((m) => m.text || '');
    const clientMessages = sent.filter((m) => String(m.chat_id) === '2002').map((m) => m.text || '');
    assert.ok(ownerMessages.some((t) => t.includes('включён')));
    assert.ok(ownerMessages.some((t) => t.includes('выключен')));
    assert.ok(ownerMessages.some((t) => t.includes('Ответ отправлен пользователю')));
    assert.ok(clientMessages.some((t) => t.includes('Сайт-визитка стоит от 3500')));
    assert.ok(clientMessages.some((t) => t.includes('Сообщение отправлено DreamX8801')));
    assert.ok(!clientMessages.some((t) => t.includes('Сайт-визитка') && t.includes('Ещё вопрос')));
    assert.equal(stderr.includes('TEST_TOKEN'), false, 'токен не должен попадать в stderr');
  } finally {
    child.kill();
    await new Promise((resolve) => server.close(resolve));
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
});
