// Hairstyle catalog. `prompt` mirrors HIGGSFIELD_TEST_PLAN.md and is applied to
// the client's photo; `previewPrompt` renders the catalog thumbnail on a
// generic model so the user can see what to expect before generating.

const IDENTITY_RULE =
  "Keep the person's identity absolutely intact: exactly the same face, facial " +
  'features and proportions, skin tone and texture, expression, glasses and ' +
  'accessories, clothing, pose, lighting, shadows and background. Do not ' +
  'beautify or retouch the face. The result must look like a real, unedited ' +
  'photograph taken with the same camera: natural hairline with baby hairs, ' +
  'realistic individual hair strands, correct shadows cast by the hair on the ' +
  'forehead and ears. Change ONLY the hair on the head.';

const PREVIEW_BASE =
  'Photorealistic natural color photograph, studio portrait of a male model, head and shoulders, face ' +
  'turned slightly to three-quarter view so the haircut is clearly visible, ' +
  'plain light gray studio background, soft diffused lighting, sharp focus, ' +
  'realistic individual hair strands. The model has';

const STYLES = [
  {
    key: 'low_fade',
    label: 'Low Fade',
    prompt:
      'Edit this photo: give the person a classic low taper fade — back and sides ' +
      'gradually faded from skin near the neckline up to short length, top neatly ' +
      'trimmed (3–4 cm) and lightly styled with a matte finish.',
    previewPrompt:
      `${PREVIEW_BASE} a classic low taper fade: back and sides gradually faded ` +
      'from skin near the neckline up to short length, top neatly trimmed (3–4 cm) ' +
      'and lightly styled with a matte finish.',
  },
  {
    key: 'undercut',
    label: 'Undercut',
    prompt:
      'Edit this photo: give the person a classic undercut — sides and back clipped ' +
      'very short with a clear disconnection, long top (8–12 cm) combed back and ' +
      'styled with light shine.',
    previewPrompt:
      `${PREVIEW_BASE} a classic undercut: sides and back clipped very short with ` +
      'a clear disconnection, long top (8–12 cm) combed back and styled with light shine.',
  },
  {
    key: 'crop',
    label: 'French Crop',
    prompt:
      'Edit this photo: give the person a textured french crop — short faded sides, ' +
      'dense choppy texture on top, short blunt fringe brought forward onto the ' +
      'forehead, matte styling.',
    previewPrompt:
      `${PREVIEW_BASE} a textured french crop: short faded sides, dense choppy ` +
      'texture on top, short blunt fringe brought forward onto the forehead, matte styling.',
  },
  {
    key: 'pompadour',
    label: 'Pompadour',
    prompt:
      'Edit this photo: give the person a pompadour — significant volume on top swept ' +
      'up and back from the forehead, tapered faded sides, styled with medium shine.',
    previewPrompt:
      `${PREVIEW_BASE} a pompadour: significant volume on top swept up and back ` +
      'from the forehead, tapered faded sides, styled with medium shine.',
  },
  {
    key: 'buzz',
    label: 'Buzz Cut',
    prompt:
      'Edit this photo: give the person a buzz cut — hair clipped uniformly very short ' +
      '(2–3 mm) all over the head, clean sharp edges along the hairline.',
    previewPrompt:
      `${PREVIEW_BASE} a buzz cut: hair clipped uniformly very short (2–3 mm) all ` +
      'over the head, clean sharp edges along the hairline.',
  },
  {
    key: 'curly_top',
    label: 'Curly Top',
    prompt:
      'Edit this photo: give the person a curly top with a low fade — sides faded ' +
      'short, dense natural-looking curls (5–8 cm) on top with defined ringlets and ' +
      'natural volume.',
    previewPrompt:
      `${PREVIEW_BASE} a curly top with a low fade: sides faded short, dense ` +
      'natural-looking curls (5–8 cm) on top with defined ringlets and natural volume.',
  },
];

// --- 4-view (front / left / right / back) mode ------------------------------

const QUAD_LAYOUT =
  'a single square photorealistic image divided into four equal panels in a ' +
  '2x2 grid, separated by thin white lines, every panel showing the SAME ' +
  'person: top-left — front view facing the camera, top-right — left side ' +
  'profile, bottom-left — right side profile, bottom-right — view from ' +
  'directly behind showing the back of the head. The person, clothing, ' +
  'lighting and plain neutral background are identical in all four panels. ' +
  'Natural skin and realistic individual hair strands.';

const QUAD_BASE_PROMPT =
  `Using the reference photo of a person, create ${QUAD_LAYOUT} Keep the ` +
  "person's CURRENT hairstyle exactly as it is in the reference photo, " +
  'consistent across all four views, and keep the face recognizably the same ' +
  'person as in the reference photo. Do not change the hairstyle.';

function quadStylePrompt(style) {
  const change = style.prompt.replace(/^Edit this photo:\s*/, '');
  return (
    'This image is a 2x2 grid showing the same person from four angles: ' +
    'front, left profile, right profile and back of the head. Edit the ' +
    `image: in ALL four panels ${change} The new haircut must be IDENTICAL ` +
    'and consistent in every panel: same length on top, same fade height, ' +
    'same texture and styling seen from every angle. Keep the 2x2 grid ' +
    'layout, panel composition, camera angles, clothing, lighting and ' +
    `background exactly as they are. ${IDENTITY_RULE}`
  );
}

module.exports = { STYLES, IDENTITY_RULE, QUAD_BASE_PROMPT, quadStylePrompt };
