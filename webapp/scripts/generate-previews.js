// Generates catalog preview images for each hairstyle into public/styles/.
// Skips styles whose preview already exists; delete a file to regenerate it.
// Usage: node scripts/generate-previews.js

const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const { STYLES } = require('../styles');

const OUT_DIR = path.join(__dirname, '..', 'public', 'styles');
const MODEL = process.env.HF_MODEL || 'nano_banana_pro';

fs.mkdirSync(OUT_DIR, { recursive: true });

function resolveHfBinary() {
  if (process.env.HF_BIN) return process.env.HF_BIN;
  const vendored = path.join(
    process.env.APPDATA || '',
    'npm/node_modules/@higgsfield/cli/vendor/hf.exe'
  );
  return fs.existsSync(vendored) ? vendored : 'higgsfield';
}
const HF_BIN = resolveHfBinary();

function hf(args, timeoutMs = 300000) {
  return new Promise((resolve, reject) => {
    execFile(
      HF_BIN,
      args,
      { timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024, windowsHide: true },
      (err, stdout, stderr) =>
        err ? reject(new Error(stderr || err.message)) : resolve(stdout)
    );
  });
}

function parseJsonOutput(stdout) {
  const text = stdout.trim();
  try {
    return JSON.parse(text);
  } catch {
    const idx = Math.min(
      ...['{', '['].map((c) => (text.indexOf(c) === -1 ? Infinity : text.indexOf(c)))
    );
    if (idx === Infinity) throw new Error(`No JSON in CLI output: ${text.slice(0, 300)}`);
    return JSON.parse(text.slice(idx));
  }
}

async function generatePreview(style) {
  const outFile = path.join(OUT_DIR, `${style.key}.png`);
  if (fs.existsSync(outFile)) {
    console.log(`skip ${style.key} (exists)`);
    return;
  }
  console.log(`generate ${style.key}...`);
  const createOut = await hf([
    'generate', 'create', MODEL,
    '--prompt', style.previewPrompt,
    '--resolution', '1k',
    '--json',
  ]);
  const ids = parseJsonOutput(createOut);
  const jobId = Array.isArray(ids) ? ids[0] : ids.id;
  const job = parseJsonOutput(await hf(['generate', 'wait', jobId, '--json']));
  if (job.status !== 'completed' || !job.result_url) {
    throw new Error(`${style.key}: job status "${job.status}"`);
  }
  const resp = await fetch(job.result_url);
  if (!resp.ok) throw new Error(`${style.key}: download HTTP ${resp.status}`);
  fs.writeFileSync(outFile, Buffer.from(await resp.arrayBuffer()));
  console.log(`done ${style.key} -> ${path.relative(process.cwd(), outFile)}`);
}

(async () => {
  const results = await Promise.allSettled(STYLES.map(generatePreview));
  const failed = results.filter((r) => r.status === 'rejected');
  for (const f of failed) console.error('FAILED:', f.reason.message);
  process.exit(failed.length ? 1 : 0);
})();
