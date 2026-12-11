// Fails CI when the built web bundle grows past budget (gzip bytes). Run after `pnpm build`.
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";

const dir = new URL("../apps/web/dist/assets/", import.meta.url);
const budgets = [
  { name: "entry chunk (index-*.js)", match: /^index-.*\.js$/, kb: 260 },
  { name: "react-pdf chunk (lazy)", match: /^react-pdf.*\.js$/, kb: 500 },
  { name: "build chunk (lazy)", match: /^BuildSteps-.*\.js$/, kb: 30 },
  { name: "all JS", match: /\.js$/, kb: 1000, sum: true },
  { name: "CSS", match: /\.css$/, kb: 30, sum: true },
];
const files = readdirSync(dir);
let failed = false;
for (const b of budgets) {
  const hit = files.filter((f) => b.match.test(f));
  const sizes = hit.map(
    (f) => gzipSync(readFileSync(join(dir.pathname.replace(/^\/(\w:)/, "$1"), f))).length,
  );
  const total = b.sum ? sizes.reduce((a, c) => a + c, 0) : Math.max(0, ...sizes);
  const kb = total / 1024;
  const ok = kb <= b.kb;
  failed ||= !ok;
  console.log(`${ok ? "ok  " : "FAIL"} ${b.name}: ${kb.toFixed(1)} KB gzip (budget ${b.kb} KB)`);
}
process.exit(failed ? 1 : 0);
