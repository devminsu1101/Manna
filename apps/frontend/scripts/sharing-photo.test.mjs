import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

// 실행: node --test scripts/sharing-photo.test.mjs (update-photo.test.mjs와 같은 방식)
function load(file, imports, fetch) {
  const exports = {};
  const source = fs.readFileSync(path.join(import.meta.dirname, "..", file), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("require", "exports", "fetch", js)((name) => imports[name], exports, fetch);
  return exports;
}

async function upload({ meStatus = 200, csrf = true, type = "image/jpeg", bytes = 4 } = {}) {
  const calls = { puts: 0, requests: 0 };
  let pathname = null;
  const blob = load("src/lib/blob.ts", { "server-only": {} });
  const route = load("src/app/api/v1/sharing-photo/route.ts", {
    "@/lib/blob": blob,
    "@vercel/blob": {
      put: async (name) => { calls.puts++; pathname = name; return { url: "https://test.public.blob.vercel-storage.com/photo.jpg" }; },
    },
  }, async () => {
    calls.requests++;
    return new Response(JSON.stringify({ id: 7 }), { status: meStatus });
  });
  const form = new FormData();
  form.append("photo", new File([new Uint8Array(bytes)], "photo.jpg", { type }));
  const response = await route.POST({
    headers: new Headers(csrf ? { "x-xsrf-token": "token" } : {}),
    cookies: { get: () => ({ value: "token" }) },
    formData: async () => form,
  });
  return { status: response.status, ...calls, pathname, body: await response.json() };
}

test("rejects missing CSRF and logged-out users before uploading", async () => {
  const noCsrf = await upload({ csrf: false });
  assert.deepEqual([noCsrf.status, noCsrf.puts, noCsrf.requests], [403, 0, 0]);
  const loggedOut = await upload({ meStatus: 401 });
  assert.deepEqual([loggedOut.status, loggedOut.puts], [401, 0]);
});
test("rejects unsupported, empty and oversized images", async () => {
  for (const options of [{ type: "image/svg+xml" }, { bytes: 0 }, { bytes: 1024 * 1024 + 1 }]) {
    const result = await upload(options);
    assert.deepEqual([result.status, result.puts], [400, 0]);
  }
});
test("stores the photo under the uploader and returns its url", async () => {
  const ok = await upload();
  assert.deepEqual([ok.status, ok.puts], [200, 1]);
  assert.match(ok.pathname, /sharings\/7\/photo\.jpg$/);
  assert.equal(ok.body.url, "https://test.public.blob.vercel-storage.com/photo.jpg");
});
