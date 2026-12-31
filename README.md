# You Found the Manual for Your Life

A 9:16 animated short film, rendered live with Three.js. 17 shots, 2 chapters, 1:22.

A booklet under your bed knows your name, your date of birth, and exactly what
happens at ten past eight. Follow it and the world rearranges itself — until
you turn the page and find it blank.

## Run

```bash
npm install
npm run dev
```

## Render the film

GitHub Actions (`render-film`) captures every frame deterministically in
Chromium/SwiftShader at 1080×1920, generates the original procedural score
(`scripts/music.py`), aligns the narration (`scripts/prepare_voice.py`,
`audio/voice.mp3`, timings in `audio/timings.json`), and assembles the final
MP4 with ffmpeg as a workflow artifact.

Rig, IK/FABRIK, camera and lighting notes live in the app's craft panel.
