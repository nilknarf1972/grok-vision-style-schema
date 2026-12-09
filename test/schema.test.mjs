import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LAYERS,
  FORENSIC_PROMPT,
  DEFAULT_GROK_VISION_MODEL,
  extractJson,
  validateStyle,
  buildGrokVisionPayload,
  composeStylePrompt
} from '../src/index.mjs';

const VALID_SAMPLE = {
  medium: {
    classification: 'editorial',
    rendering_technique: 'flat screenprint ink with subtle halftone grain',
    era_or_movement: '1970s Swiss poster grid'
  },
  palette: {
    polarity: 'dark',
    temperature: 'warm',
    colors: [
      { role: 'ground', hex: '#141B2D', dominance_pct: 55 },
      { role: 'surface', hex: '#1F2940', dominance_pct: 20 },
      { role: 'primary_ink', hex: '#F4F6FB', dominance_pct: 15 },
      { role: 'accent', hex: '#FF7B63', dominance_pct: 10 }
    ],
    saturation_ceiling: 'balanced',
    banned_hues: ['neon lime', 'magenta']
  },
  lighting_and_atmosphere: {
    key_light_direction: 'flat overhead diffused lighting',
    shadows: 'crisp 2px offset drop shadows at 25% opacity',
    highlights_and_glow: 'strictly flat matte highlights',
    texture_and_grain: 'fine 3% paper grain overlay'
  },
  composition_and_camera: {
    aspect_ratio: '16:9',
    layout_grammar: 'asymmetric two-column Swiss grid',
    focal_hierarchy: 'oversized headline left, tilted card motif right',
    depth_and_lens: 'flat 2D orthographic plane',
    negative_space_ratio: 'generous 32px outer margins'
  },
  materials_and_geometry: {
    surfaces: 'matte coated card stock',
    shapes_and_edges: '14px rounded corners with 1px hairline borders',
    icon_and_line_style: '2px round-cap monoline strokes'
  },
  typography: {
    primary_font_feel: 'geometric heavy sans-serif, tight -0.03em tracking',
    secondary_and_mono: 'tabular monospace metadata pills at 11px uppercase',
    text_treatment: 'left-aligned headline with coral accent word'
  },
  reproduction_guardrails: {
    must_preserve: [
      'deep midnight navy ground #141B2D',
      'coral-red highlight #FF7B63 at 10% dominance',
      'flat matte editorial finish with 3% grain',
      '14px rounded cards with hairline borders',
      'heavy geometric sans headline paired with monospace labels'
    ],
    never_do: [
      'photorealistic 3D bevels or lens flares',
      'neon green or magenta accents',
      'centered cluttered clip-art layouts',
      'glossy wet gradients',
      'thin cursive display fonts'
    ],
    style_prompt_seed:
      'Flat matte 1970s Swiss editorial poster graphic on deep midnight navy #141B2D with coral accent #FF7B63, generous margins, asymmetric two-column layout, 14px rounded card panels, crisp hairline borders, subtle 3% paper grain, heavy geometric sans-serif typography, zero photorealism or gloss.'
  }
};

test('prompt covers all 7 layers and forbids subject leakage', () => {
  assert.equal(LAYERS.length, 7);
  for (const layer of LAYERS) assert.match(FORENSIC_PROMPT, new RegExp(`"${layer}"`));
  assert.match(FORENSIC_PROMPT, /Strip ALL subject matter/);
});

test('extractJson recovers valid JSON from markdown fences and prose', () => {
  assert.deepEqual(extractJson('Here is your result:\n```json\n{"a":1}\n```\nDone!'), { a: 1 });
  assert.deepEqual(extractJson('Lead text {"ok":true,"n":7} trailing'), { ok: true, n: 7 });
  assert.throws(() => extractJson(''), /Empty response/);
  assert.throws(() => extractJson('no braces here'), /No JSON object/);
});

test('validateStyle passes a well-formed 7-layer style with zero warnings', () => {
  const res = validateStyle(VALID_SAMPLE);
  assert.equal(res.ok, true, res.errors.join('; '));
  assert.deepEqual(res.warnings, []);
});

test('validateStyle flags structural errors and vague banned words', () => {
  const broken = structuredClone(VALID_SAMPLE);
  delete broken.palette;
  assert.equal(validateStyle(broken).ok, false);

  const vague = structuredClone(VALID_SAMPLE);
  vague.medium.rendering_technique = 'super modern clean aesthetic';
  const res = validateStyle(vague);
  assert.equal(res.ok, true);
  assert.ok(res.warnings.some((w) => /Vague words/.test(w)));
});

test('buildGrokVisionPayload constructs a valid xAI Chat Completions vision body', () => {
  const payload = buildGrokVisionPayload({
    imageUrl: 'data:image/png;base64,iVBORw0KGgo='
  });
  assert.equal(payload.model, DEFAULT_GROK_VISION_MODEL);
  assert.equal(payload.messages[0].content[0].type, 'image_url');
  assert.equal(payload.messages[0].content[1].text, FORENSIC_PROMPT);
  assert.throws(() => buildGrokVisionPayload({ imageUrl: 'http://insecure.example/a.png' }), /data:image\/.*https:\/\//);
});

test('composeStylePrompt locks style DNA and injects new subject', () => {
  const prompt = composeStylePrompt(VALID_SAMPLE, {
    subject: 'a retro coffee grinder on a wooden desk',
    aspectRatio: '16:9'
  });
  assert.match(prompt, /^STYLE:/);
  assert.match(prompt, /SUBJECT: a retro coffee grinder/);
  assert.match(prompt, /#FF7B63/);
  assert.match(prompt, /MUST PRESERVE:/);
  assert.match(prompt, /NEVER DO:/);
});
