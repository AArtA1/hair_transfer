const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { execFile } = require('child_process');

const PORT = process.env.PORT || 3000;
const ROOT = path.resolve(__dirname, '..'); // hair_transfer repo root
const PHOTOS_DIR = path.join(ROOT, 'photos');
const REFS_DIR = path.join(ROOT, 'references');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const RESULTS_DIR = path.join(__dirname, 'results');
const CACHE_FILE = path.join(__dirname, '.upload-cache.json');
const MANIFEST_FILE = path.join(RESULTS_DIR, 'manifest.json');

for (const dir of [UPLOADS_DIR, RESULTS_DIR]) fs.mkdirSync(dir, { recursive: true });

// --- Higgsfield CLI -------------------------------------------------------

// npm postinstall is broken on this machine, the real binary lives in vendor/
function resolveHfBinary() {
  if (process.env.HF_BIN) return process.env.HF_BIN;
  const vendored = path.join(
    process.env.APPDATA || '',
    'npm/node_modules/@higgsfield/cli/vendor/hf.exe'
  );
  if (fs.existsSync(vendored)) return vendored;
  return 'higgsfield';
}
const HF_BIN = resolveHfBinary();

function hf(args, timeoutMs = 300000) {
  return new Promise((resolve, reject) => {
    execFile(
      HF_BIN,
      args,
      { timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024, windowsHide: true },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(`higgsfield ${args.slice(0, 2).join(' ')} failed: ${stderr || err.message}`));
        } else {
          resolve(stdout);
        }
      }
    );
  });
}

// CLI may print progress lines before the JSON payload
function parseJsonOutput(stdout) {
  const text = stdout.trim();
  try {
    return JSON.parse(text);
  } catch {
    const idx = Math.min(
      ...['{', '['].map((c) => {
        const i = text.indexOf(c);
        return i === -1 ? Infinity : i;
      })
    );
    if (idx === Infinity) throw new Error(`No JSON in CLI output: ${text.slice(0, 300)}`);
    return JSON.parse(text.slice(idx));
  }
}

// --- upload cache: local file -> Higgsfield media id ----------------------

function loadCache() {
  try {
    return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
  } catch {
    return {};
  }
}
function saveCache(cache) {
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
}

function fileKey(absPath) {
  const st = fs.statSync(absPath);
  return crypto
    .createHash('sha1')
    .update(`${absPath}|${st.size}|${st.mtimeMs}`)
    .digest('hex');
}

async function ensureUploaded(absPath) {
  const cache = loadCache();
  const key = fileKey(absPath);
  if (cache[key]) return cache[key];
  const out = await hf(['upload', 'create', absPath, '--json']);
  const media = parseJsonOutput(out);
  if (!media.id) throw new Error(`Upload returned no id: ${JSON.stringify(media)}`);
  cache[key] = media.id;
  saveCache(cache);
  return media.id;
}

// --- generation archive: every result is recorded in results/manifest.json --

function loadManifest() {
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));
  } catch {
    return [];
  }
}
function saveManifest(records) {
  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(records, null, 2));
}
function genKey(photo, styleKey, resolution, mode = 'single') {
  const base = `${photo}|${styleKey}|${resolution}|${MODEL}`;
  return mode === 'single' ? base : `${base}|${mode}`;
}
function findLatest(records, key) {
  for (let i = records.length - 1; i >= 0; i--) {
    if (records[i].key === key && fs.existsSync(path.join(RESULTS_DIR, records[i].file))) {
      return records[i];
    }
  }
  return null;
}

// --- hairstyles (see styles.js) --------------------------------------------

const { STYLES, IDENTITY_RULE, QUAD_BASE_PROMPT, quadStylePrompt } = require('./styles');

const MODEL = process.env.HF_MODEL || 'nano_banana_pro';
const VIDEO_MODEL = process.env.HF_VIDEO_MODEL || 'kling3_0';

const VIDEO_PROMPT =
  'Seamless barbershop makeover transition: the person stays still, facing ' +
  'the camera exactly as in the first frame, while their hairstyle smoothly ' +
  'and naturally transforms into the new haircut from the last frame. Face, ' +
  'identity, expression, clothing, lighting and background remain exactly ' +
  'the same throughout. Static camera, no zoom, no cuts, photorealistic, ' +
  'no warping artifacts on the face.';

// --- photo path resolution (no traversal outside allowed dirs) ------------

const SOURCES = { photos: PHOTOS_DIR, uploads: UPLOADS_DIR, references: REFS_DIR };

function resolvePhoto(rel) {
  const [source, ...rest] = String(rel).split('/');
  const base = SOURCES[source];
  if (!base || rest.length === 0) throw new Error(`Bad photo path: ${rel}`);
  const abs = path.resolve(base, rest.join('/'));
  if (!abs.startsWith(base + path.sep)) throw new Error(`Bad photo path: ${rel}`);
  if (!fs.existsSync(abs)) throw new Error(`Photo not found: ${rel}`);
  return abs;
}

// --- app -------------------------------------------------------------------

const app = express();
// deck-web slide 08 ("Живое демо") calls this API from a file:// page —
// allow cross-origin requests
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/photos', express.static(PHOTOS_DIR));
app.use('/uploads', express.static(UPLOADS_DIR));
app.use('/results', express.static(RESULTS_DIR));

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOADS_DIR,
    filename: (req, file, cb) => {
      const safe = file.originalname.replace(/[^\w.-]+/g, '_');
      cb(null, `${Date.now()}_${safe}`);
    },
  }),
  limits: { fileSize: 25 * 1024 * 1024 },
});

app.get('/api/styles', (req, res) => {
  res.json(
    STYLES.map(({ key, label }) => {
      const previewFile = path.join(__dirname, 'public', 'styles', `${key}.png`);
      return { key, label, preview: fs.existsSync(previewFile) ? `styles/${key}.png` : null };
    })
  );
});

app.get('/api/photos', (req, res) => {
  const list = [];
  for (const [source, dir] of Object.entries(SOURCES)) {
    if (source === 'references' || !fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      if (/\.(jpe?g|png|webp)$/i.test(name) && fs.statSync(path.join(dir, name)).isFile()) {
        list.push(`${source}/${name}`);
      }
    }
  }
  res.json(list);
});

app.post('/api/upload', upload.single('photo'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file' });
  res.json({ photo: `uploads/${req.file.filename}` });
});

app.get('/api/history', (req, res) => {
  const { photo, kind } = req.query; // kind: 'image' | 'video' | absent = all
  const records = loadManifest()
    .filter(
      (r) =>
        (!photo || r.photo === photo) &&
        (!kind || (kind === 'video' ? r.kind === 'video' : r.kind !== 'video')) &&
        r.style !== '__quad_base' && // internal intermediate, not a tryout
        fs.existsSync(path.join(RESULTS_DIR, r.file))
    )
    .reverse()
    .map((r) => ({
      ...r,
      result: `results/${r.file}`,
      base: r.baseFile ? `results/${r.baseFile}` : null,
      still: r.stillFile ? `results/${r.stillFile}` : null,
    }));
  res.json(records);
});

// One Higgsfield image job: prompt + reference -> downloaded file in results/
async function runGeneration(prompt, mediaId, resolution, fileName) {
  const createOut = await hf([
    'generate', 'create', MODEL,
    '--prompt', prompt,
    '--image-references', mediaId,
    '--resolution', resolution,
    '--json',
  ]);
  const jobIds = parseJsonOutput(createOut);
  const jobId = Array.isArray(jobIds) ? jobIds[0] : jobIds.id;
  if (!jobId) throw new Error(`No job id in: ${createOut.slice(0, 300)}`);

  const waitOut = await hf(['generate', 'wait', jobId, '--json']);
  const job = parseJsonOutput(waitOut);
  if (job.status !== 'completed' || !job.result_url) {
    throw new Error(`Job ${jobId} finished with status "${job.status}" and no result`);
  }

  const resp = await fetch(job.result_url);
  if (!resp.ok) throw new Error(`Result download failed: HTTP ${resp.status}`);
  fs.writeFileSync(path.join(RESULTS_DIR, fileName), Buffer.from(await resp.arrayBuffer()));
  return jobId;
}

// The 4-view base grid (current hairstyle) is generated once per photo and
// reused: new hairstyles are applied by EDITING this grid, so the before and
// after grids stay panel-aligned for the comparison slider.
async function ensureQuadBase(photo, absPhoto, resolution) {
  const key = genKey(photo, '__quad_base', resolution, 'quad');
  const existing = findLatest(loadManifest(), key);
  if (existing) return existing;

  console.log(`[gen] quad base for ${photo} (${MODEL}, ${resolution})`);
  const mediaId = await ensureUploaded(absPhoto);
  const fileName = `${path.parse(photo.split('/').pop()).name}_quadbase_${Date.now()}.png`;
  const jobId = await runGeneration(QUAD_BASE_PROMPT, mediaId, resolution, fileName);

  const manifest = loadManifest();
  const record = {
    key,
    photo,
    style: '__quad_base',
    mode: 'quad',
    resolution,
    model: MODEL,
    file: fileName,
    jobId,
    createdAt: new Date().toISOString(),
  };
  manifest.push(record);
  saveManifest(manifest);
  return record;
}

// Styled still for a photo+style pair, generated once and reused (also the
// end-frame source for videos).
async function ensureStyledStill(photo, absPhoto, style, resolution) {
  const key = genKey(photo, style.key, resolution, 'single');
  const existing = findLatest(loadManifest(), key);
  if (existing) return existing;

  console.log(`[gen] still for video: ${photo} -> ${style.key}`);
  const mediaId = await ensureUploaded(absPhoto);
  const fileName = `${path.parse(photo.split('/').pop()).name}_${style.key}_${Date.now()}.png`;
  const jobId = await runGeneration(`${style.prompt} ${IDENTITY_RULE}`, mediaId, resolution, fileName);

  const manifest = loadManifest();
  const record = {
    key,
    photo,
    style: style.key,
    mode: 'single',
    resolution,
    model: MODEL,
    file: fileName,
    jobId,
    createdAt: new Date().toISOString(),
  };
  manifest.push(record);
  saveManifest(manifest);
  return record;
}

// Before/after makeover video: Kling morph from the original photo
// (start frame) to the styled still (end frame).
app.post('/api/video', async (req, res) => {
  const { photo, style: styleKey, resolution = '1k', force = false } = req.body || {};
  const style = STYLES.find((s) => s.key === styleKey);
  try {
    if (!style) throw new Error(`Unknown style: ${styleKey}`);
    if (!['1k', '2k', '4k'].includes(resolution)) throw new Error(`Bad resolution: ${resolution}`);
    const absPhoto = resolvePhoto(photo);

    const key = `${photo}|${style.key}|${VIDEO_MODEL}|5s|video`;
    if (!force) {
      const existing = findLatest(loadManifest(), key);
      if (existing) {
        console.log(`[video] cache hit: ${key} -> ${existing.file}`);
        return res.json({
          result: `results/${existing.file}`,
          still: existing.stillFile ? `results/${existing.stillFile}` : null,
          cached: true,
        });
      }
    }

    const still = await ensureStyledStill(photo, absPhoto, style, resolution);
    const startId = await ensureUploaded(absPhoto);
    const endId = await ensureUploaded(path.join(RESULTS_DIR, still.file));

    console.log(`[video] ${photo} -> ${style.key} (${VIDEO_MODEL}, 5s)`);
    const createOut = await hf([
      'generate', 'create', VIDEO_MODEL,
      '--prompt', VIDEO_PROMPT,
      '--start-image', startId,
      '--end-image', endId,
      '--duration', '5',
      '--mode', 'std',
      '--sound', 'off',
      '--aspect-ratio', '1:1',
      '--json',
    ]);
    const jobIds = parseJsonOutput(createOut);
    const jobId = Array.isArray(jobIds) ? jobIds[0] : jobIds.id;
    if (!jobId) throw new Error(`No job id in: ${createOut.slice(0, 300)}`);

    // video jobs take minutes, wait up to 15
    const waitOut = await hf(['generate', 'wait', jobId, '--json'], 900000);
    const job = parseJsonOutput(waitOut);
    if (job.status !== 'completed' || !job.result_url) {
      throw new Error(`Video job ${jobId} finished with status "${job.status}" and no result`);
    }

    const fileName = `${path.parse(photo.split('/').pop()).name}_${style.key}_video_${Date.now()}.mp4`;
    const resp = await fetch(job.result_url);
    if (!resp.ok) throw new Error(`Result download failed: HTTP ${resp.status}`);
    fs.writeFileSync(path.join(RESULTS_DIR, fileName), Buffer.from(await resp.arrayBuffer()));

    const manifest = loadManifest();
    manifest.push({
      key,
      photo,
      style: style.key,
      kind: 'video',
      videoModel: VIDEO_MODEL,
      resolution,
      model: MODEL,
      file: fileName,
      stillFile: still.file,
      jobId,
      createdAt: new Date().toISOString(),
    });
    saveManifest(manifest);

    console.log(`[video] done: results/${fileName}`);
    res.json({ result: `results/${fileName}`, still: `results/${still.file}`, jobId });
  } catch (err) {
    console.error(`[video] error:`, err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/generate', async (req, res) => {
  const { photo, style: styleKey, resolution = '1k', mode = 'single', force = false } = req.body || {};
  const style = STYLES.find((s) => s.key === styleKey);
  try {
    if (!style) throw new Error(`Unknown style: ${styleKey}`);
    if (!['1k', '2k', '4k'].includes(resolution)) throw new Error(`Bad resolution: ${resolution}`);
    if (!['single', 'quad'].includes(mode)) throw new Error(`Bad mode: ${mode}`);
    const absPhoto = resolvePhoto(photo);

    const key = genKey(photo, style.key, resolution, mode);
    if (!force) {
      const existing = findLatest(loadManifest(), key);
      if (existing) {
        console.log(`[gen] cache hit: ${key} -> ${existing.file}`);
        return res.json({
          result: `results/${existing.file}`,
          base: existing.baseFile ? `results/${existing.baseFile}` : null,
          cached: true,
        });
      }
    }

    let mediaId;
    let prompt;
    let baseRec = null;
    if (mode === 'quad') {
      baseRec = await ensureQuadBase(photo, absPhoto, resolution);
      mediaId = await ensureUploaded(path.join(RESULTS_DIR, baseRec.file));
      prompt = quadStylePrompt(style);
    } else {
      mediaId = await ensureUploaded(absPhoto);
      prompt = `${style.prompt} ${IDENTITY_RULE}`;
    }

    console.log(`[gen] ${photo} -> ${style.key} (${MODEL}, ${resolution}, ${mode})`);
    const suffix = mode === 'quad' ? '_quad' : '';
    const fileName = `${path.parse(photo.split('/').pop()).name}_${style.key}${suffix}_${Date.now()}.png`;
    const jobId = await runGeneration(prompt, mediaId, resolution, fileName);

    const manifest = loadManifest();
    manifest.push({
      key,
      photo,
      style: style.key,
      mode,
      resolution,
      model: MODEL,
      file: fileName,
      baseFile: baseRec ? baseRec.file : undefined,
      jobId,
      createdAt: new Date().toISOString(),
    });
    saveManifest(manifest);

    console.log(`[gen] done: results/${fileName}`);
    res.json({
      result: `results/${fileName}`,
      base: baseRec ? `results/${baseRec.file}` : null,
      jobId,
    });
  } catch (err) {
    console.error(`[gen] error:`, err.message);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Hair tryout webapp: http://localhost:${PORT}`);
  console.log(`Model: ${MODEL}, CLI: ${HF_BIN}`);
});
