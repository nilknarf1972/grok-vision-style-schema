# grok-vision-style-schema

**Zero-dependency 7-layer visual style extraction prompt, JSON recovery, strict schema validator, and xAI / Grok Vision API payload builder.**

Extracted as a clean MIT open-source developer toolkit from [**PrimoMEMEs**](https://github.com/nilknarf1972/PrimoMEMEs) (Live Demo: [primoittech.com/primomemes/](https://primoittech.com/primomemes/)) by **Primo IT Tech LLC** (Jupiter, FL).

---

## Why This Exists

When asking a vision model (such as **xAI / Grok Vision**) to copy a reference image's visual look, free-form descriptions usually leak subject matter (*"a cat in a cafe"*) or vague adjectives (*"modern, clean, aesthetic"*).

`grok-vision-style-schema` enforces a **7-layer forensic style JSON contract** with:
- **Zero subject leakage** (describes *how* it looks, never *what* it shows)
- **Concrete measurements** (hex codes, dominance percentages summing near 100%, shadows, lighting, surfaces, typography)
- **Resilient JSON recovery** (`extractJson` strips markdown fences and surrounding prose)
- **Strict validation** (`validateStyle` separates structural `errors` from prompt-drift `warnings`, including banned vague words)
- **xAI / Grok Vision payload helper** (`buildGrokVisionPayload` builds a ready-to-POST `https://api.x.ai/v1/chat/completions` body — zero SDKs, zero stored keys)

---

## Quick Start (Node 20+, Zero Dependencies)

```js
import {
  DEFAULT_XAI_ENDPOINT,
  buildGrokVisionPayload,
  extractJson,
  validateStyle,
  composeStylePrompt
} from './src/index.mjs';

// 1. Build a Grok Vision API payload (pass your own data URL or HTTPS image URL)
const payload = buildGrokVisionPayload({
  imageUrl: 'https://example.com/reference-poster.png',
  model: 'grok-2-vision-latest'
});

// 2. Call xAI using your own XAI_API_KEY from environment variables
const res = await fetch(DEFAULT_XAI_ENDPOINT, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${process.env.XAI_API_KEY}`
  },
  body: JSON.stringify(payload)
});
const data = await res.json();

// 3. Recover & validate the 7-layer style JSON
const style = extractJson(data.choices[0].message.content);
const check = validateStyle(style);
if (!check.ok) throw new Error(check.errors.join('; '));

// 4. Lock the visual DNA and swap in a brand-new subject
const nextPrompt = composeStylePrompt(style, {
  subject: 'a vintage brass espresso machine on a wooden counter',
  aspectRatio: '16:9'
});
console.log(nextPrompt);
```

## Run Tests

```bash
npm test
```

## The 7 Style Layers

1. `medium` — classification, rendering technique, era/movement
2. `palette` — polarity, temperature, hex colors with `role` & `dominance_pct`, saturation ceiling, banned hues
3. `lighting_and_atmosphere` — key light direction, shadows, highlights/glow, texture/grain
4. `composition_and_camera` — aspect ratio, layout grammar, focal hierarchy, depth/lens, negative space
5. `materials_and_geometry` — surfaces, shapes/edges, icon & line style
6. `typography` — primary font feel, secondary/mono pairing, text treatment
7. `reproduction_guardrails` — 5 `must_preserve` rules, 5 `never_do` rules, and a ~40-word `style_prompt_seed`

## Live Showcase & License

- **Live App Demo:** [primoittech.com/primomemes/](https://primoittech.com/primomemes/)
- **Companion App Repo:** [github.com/nilknarf1972/PrimoMEMEs](https://github.com/nilknarf1972/PrimoMEMEs)
- **License:** MIT © 2026 Primo IT Tech LLC (Keith Franklin)
