/**
 * grok-vision-style-schema — Zero-dependency 7-layer visual style extraction
 * prompt, JSON recovery, strict validator, prompt composer & xAI/Grok Vision
 * API request builder.
 *
 * MIT License — Primo IT Tech LLC (Jupiter, FL)
 */

export const LAYERS = Object.freeze([
  'medium',
  'palette',
  'lighting_and_atmosphere',
  'composition_and_camera',
  'materials_and_geometry',
  'typography',
  'reproduction_guardrails'
]);

export const LAYER_FIELDS = Object.freeze({
  medium: ['classification', 'rendering_technique', 'era_or_movement'],
  palette: ['polarity', 'temperature', 'colors', 'saturation_ceiling', 'banned_hues'],
  lighting_and_atmosphere: ['key_light_direction', 'shadows', 'highlights_and_glow', 'texture_and_grain'],
  composition_and_camera: ['aspect_ratio', 'layout_grammar', 'focal_hierarchy', 'depth_and_lens', 'negative_space_ratio'],
  materials_and_geometry: ['surfaces', 'shapes_and_edges', 'icon_and_line_style'],
  typography: ['primary_font_feel', 'secondary_and_mono', 'text_treatment'],
  reproduction_guardrails: ['must_preserve', 'never_do', 'style_prompt_seed']
});

export const COLOR_ROLES = Object.freeze(['ground', 'surface', 'primary_ink', 'secondary_ink', 'accent']);

export const DEFAULT_XAI_ENDPOINT = 'https://api.x.ai/v1/chat/completions';
export const DEFAULT_GROK_VISION_MODEL = 'grok-2-vision-latest';

export const FORENSIC_PROMPT = `Perform a forensic visual style extraction of the attached image and output a single valid JSON object.

Rules:
1. Strip ALL subject matter. Never mention objects, people, brands, logos, characters or any copy/text content. Describe only HOW it looks, never WHAT it shows.
2. Concrete and measurable only. Banned words: "modern", "clean", "aesthetic", "nice", "beautiful". Use hex codes, percentages, angles, weights and named techniques instead.
3. Null if absent. If a layer or field does not apply (for example the image has no text), set it to null. Never guess.

Return exactly this JSON schema (7 layers, 1 object, no markdown fences, no commentary):
{
  "medium": {
    "classification": "photo | 3d | vector | editorial | ui | mixed",
    "rendering_technique": "exact finish, lens/brush/engine look, sharpness",
    "era_or_movement": "specific design or photographic lineage"
  },
  "palette": {
    "polarity": "light | dark | high-contrast",
    "temperature": "cool | neutral | warm",
    "colors": [{ "role": "ground | surface | primary_ink | secondary_ink | accent", "hex": "#000000", "dominance_pct": 0 }],
    "saturation_ceiling": "muted | balanced | vivid",
    "banned_hues": ["colors explicitly absent from this style"]
  },
  "lighting_and_atmosphere": {
    "key_light_direction": "angle and hardness (soft diffused vs hard directional)",
    "shadows": "density, softness, edge falloff, and tint",
    "highlights_and_glow": "specular intensity, rim light, bloom, or strictly flat",
    "texture_and_grain": "paper tooth, film grain, noise, halftone, or smooth digital"
  },
  "composition_and_camera": {
    "aspect_ratio": "detected framing",
    "layout_grammar": "grid, symmetry, centered, or asymmetric",
    "focal_hierarchy": "exact eye path from primary anchor to secondary details",
    "depth_and_lens": "flat 2D vs depth-of-field, focal length feel, camera angle",
    "negative_space_ratio": "tight | balanced | generous + edge margin feel"
  },
  "materials_and_geometry": {
    "surfaces": "matte, glossy, glass, paper, metal, or flat vector",
    "shapes_and_edges": "corner radius feel, border weight, hairline vs bold",
    "icon_and_line_style": "stroke weight, caps, filled vs outline, recurring motifs"
  },
  "typography": {
    "primary_font_feel": "category, weight, casing, tracking",
    "secondary_and_mono": "body/label pairing and size contrast ratio",
    "text_treatment": "alignment, highlights, pills, underlines, or null"
  },
  "reproduction_guardrails": {
    "must_preserve": ["5 non-negotiable traits that make this style unmistakable"],
    "never_do": ["5 things that immediately break the style"],
    "style_prompt_seed": "one dense 40-word paragraph ready to prepend to any new generation"
  }
}

Palette: list every significant color with its role and an integer dominance_pct; the percentages should add up to about 100.`;

/**
 * Recover the first JSON object from a model response (handles ```json fences and prose).
 */
export function extractJson(text) {
  if (text && typeof text === 'object') return text;
  const raw = String(text ?? '').trim();
  if (!raw) throw new Error('Empty response: no JSON found');
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  try {
    return JSON.parse(candidate);
  } catch {}
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('No JSON object found in the response');
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch (err) {
    throw new Error(`Response contained invalid JSON: ${err.message}`);
  }
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const BANNED_WORDS = ['modern', 'clean', 'aesthetic', 'nice', 'beautiful'];

/**
 * Validate a 7-layer visual style JSON object.
 * - errors: structural defects (missing required layers, invalid hex, bad types)
 * - warnings: drift from prompt rules (percentage sum, guardrail counts, vague words)
 */
export function validateStyle(style) {
  const errors = [];
  const warnings = [];
  if (!isPlainObject(style)) return { ok: false, errors: ['Top level must be a JSON object'], warnings };

  for (const layer of LAYERS) {
    if (!(layer in style)) {
      errors.push(`Missing layer "${layer}"`);
      continue;
    }
    const value = style[layer];
    if (value === null) {
      if (layer === 'palette' || layer === 'reproduction_guardrails') {
        errors.push(`Layer "${layer}" cannot be null`);
      }
      continue;
    }
    if (!isPlainObject(value)) {
      errors.push(`Layer "${layer}" must be an object or null`);
      continue;
    }
    for (const field of LAYER_FIELDS[layer]) {
      if (!(field in value)) warnings.push(`"${layer}.${field}" is missing`);
    }
  }

  const extra = Object.keys(style).filter((k) => !LAYERS.includes(k));
  if (extra.length) warnings.push(`Extra top-level keys ignored: ${extra.join(', ')}`);

  const palette = isPlainObject(style.palette) ? style.palette : null;
  if (palette) {
    if (!Array.isArray(palette.colors) || palette.colors.length === 0) {
      errors.push('"palette.colors" must be a non-empty array');
    } else {
      let total = 0;
      palette.colors.forEach((c, i) => {
        if (!isPlainObject(c)) {
          errors.push(`palette.colors[${i}] must be an object`);
          return;
        }
        if (!HEX_RE.test(String(c.hex || ''))) errors.push(`palette.colors[${i}].hex "${c.hex}" is not a hex color`);
        if (c.role && !COLOR_ROLES.includes(c.role)) warnings.push(`palette.colors[${i}].role "${c.role}" is not a standard role`);
        const pct = Number(c.dominance_pct);
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) errors.push(`palette.colors[${i}].dominance_pct must be 0-100`);
        else total += pct;
      });
      if (total && (total < 90 || total > 110)) {
        warnings.push(`Color dominance adds up to ${total}%, not about 100%`);
      }
    }
    if (palette.banned_hues != null && !Array.isArray(palette.banned_hues)) {
      errors.push('"palette.banned_hues" must be an array');
    }
  }

  const guard = isPlainObject(style.reproduction_guardrails) ? style.reproduction_guardrails : null;
  if (guard) {
    for (const key of ['must_preserve', 'never_do']) {
      if (!Array.isArray(guard[key])) errors.push(`"reproduction_guardrails.${key}" must be an array`);
      else if (guard[key].length !== 5) warnings.push(`"reproduction_guardrails.${key}" has ${guard[key].length} items, expected 5`);
    }
    const seed = guard.style_prompt_seed;
    if (typeof seed !== 'string' || !seed.trim()) {
      errors.push('"reproduction_guardrails.style_prompt_seed" must be a non-empty string');
    } else {
      const words = seed.trim().split(/\s+/).length;
      if (words < 25 || words > 60) warnings.push(`style_prompt_seed is ${words} words, expected about 40`);
    }
  }

  const flat = JSON.stringify(style).toLowerCase();
  const vague = BANNED_WORDS.filter((w) => new RegExp(`\\b${w}\\b`).test(flat));
  if (vague.length) warnings.push(`Vague words the prompt bans: ${vague.join(', ')}`);

  return { ok: errors.length === 0, errors, warnings };
}

/**
 * Build a ready-to-POST xAI / Grok Vision Chat Completions payload (no network call, no keys stored).
 */
export function buildGrokVisionPayload({
  imageUrl,
  model = DEFAULT_GROK_VISION_MODEL,
  detail = 'high',
  temperature = 0.2
} = {}) {
  const url = String(imageUrl || '').trim();
  if (!url || (!url.startsWith('data:image/') && !url.startsWith('https://'))) {
    throw new Error('imageUrl must be a data:image/... data URL or https:// image URL');
  }
  return {
    model,
    temperature,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url, detail } },
          { type: 'text', text: FORENSIC_PROMPT }
        ]
      }
    ]
  };
}

/**
 * Compose a locked generation prompt from a validated 7-layer style + new subject/aspect ratio.
 */
export function composeStylePrompt(style, { subject = '', aspectRatio = '', includeFullJson = false } = {}) {
  const check = validateStyle(style);
  if (!check.ok) throw new Error(`Style is not valid: ${check.errors[0]}`);
  const g = style.reproduction_guardrails;
  const colors = (style.palette.colors || [])
    .map((c) => `${c.hex} ${c.role || ''} ${Number(c.dominance_pct)}%`.replace(/\s+/g, ' ').trim())
    .join(', ');
  const aspect = String(aspectRatio || '').trim() || style.composition_and_camera?.aspect_ratio || '';
  const lines = [`STYLE: ${g.style_prompt_seed.trim()}`];
  if (subject.trim()) lines.push(`SUBJECT: ${subject.trim()}`);
  if (aspect) lines.push(`ASPECT RATIO: ${aspect}`);
  if (colors) lines.push(`PALETTE: ${colors}`);
  if (g.must_preserve?.length) lines.push(`MUST PRESERVE: ${g.must_preserve.filter(Boolean).join('; ')}.`);
  if (g.never_do?.length) lines.push(`NEVER DO: ${g.never_do.filter(Boolean).join('; ')}.`);
  if (includeFullJson) lines.push('', 'STYLE_JSON:', JSON.stringify(style, null, 2));
  return lines.join('\n');
}
