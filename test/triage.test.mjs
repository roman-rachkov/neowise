import assert from "node:assert/strict";
import { once } from "node:events";
import { after, test } from "node:test";
import { server } from "../app.mjs";

server.listen(0, "127.0.0.1");
await once(server, "listening");
after(() => server.close());
const url = `http://127.0.0.1:${server.address().port}/api/triage`;

async function post(body, expectedStatus, expectedBody) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(3000),
    body,
  });
  const result = await response.json();
  assert.equal(response.status, expectedStatus);
  assert.deepEqual(result, expectedBody);
}

for (const [text, topic] of [
  ["Когда будет доставка?", "delivery"],
  ["Какая цена подписки?", "pricing"],
  ["Как изменить имя?", "other"],
]) {
  test(`Готовый черновик для темы ${topic}`, async () => {
    await post(JSON.stringify({ text }), 200, {
      status: "ready",
      topic,
      draft: "Спасибо за обращение. Уточним детали заявки.",
    });
  });
}

for (const body of [
  "", "{", "null", "{}", '{"text":null}', '{"text":42}', '{"text":[]}',
  '{"text":""}', JSON.stringify({ text: " \t\n " }),
]) {
  test(`Некорректный запрос — ${body || "пустое тело"}`, async () => {
    await post(body, 400, { status: "invalid_input" });
  });
}

const manualReview = { status: "manual_review", topic: null, draft: null };
for (const text of ["[error]", "[bad-json]", "[bad-topic]", "[empty-draft]"]) {
  test(`Ручная проверка при ${text}`, async () => {
    await post(JSON.stringify({ text }), 200, manualReview);
  });
}

test("Ручная проверка по таймауту до завершения имитатора", async () => {
  const start = performance.now();
  await post(JSON.stringify({ text: "[timeout]" }), 200, manualReview);
  const elapsed = performance.now() - start;
  // Допуск на HTTP и планировщик, но не на полную задержку имитатора (1200 мс).
  assert.ok(elapsed < 700, `Ответ занял ${elapsed} мс`);
});
