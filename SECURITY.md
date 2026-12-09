# Security Policy — `grok-vision-style-schema`

- This library performs pure local JSON parsing, validation, and request payload construction with **zero network calls** and **zero runtime dependencies**.
- Never hardcode `XAI_API_KEY` or other provider credentials in source files; pass keys strictly via environment variables in `Authorization: Bearer` headers.
- `buildGrokVisionPayload()` rejects non-HTTPS image URLs (accepting only `https://` or `data:image/` URLs).
- Report security issues to `support@primoittech.com`.
