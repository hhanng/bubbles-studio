# Bubbles Studio

Design a tiny pixel pet in your browser and send it, over WiFi, to the
[Bubbles desk aquarium](https://github.com/hhanng/bubbles-desk-aquarium). The ESP32 checks for a new pet every
10 seconds, keeps it in flash, and swims it around the OLED. The goldfish is still the original and one tap away.

**Live:** https://hhanng.github.io/bubbles-studio/

## How it works

```
browser  --bubbles_set_pet(code, name, sprite)-->  Supabase  <--bubbles_get_pet(code, rev)--  ESP32 (every 10 s)
```

- **Sprite format:** 32 x 24 pixels, 1 bit each, two animation frames, facing right.
  192 bytes = 384 hex characters: frame A, then frame B, 4 bytes per row, top bit first.
  The firmware mirrors it for swimming left.
- **Pairing code:** a long random string that lives in the aquarium's `config.h` and in your browser.
  The database only exposes two functions that need it; the table itself is closed (see `supabase/schema.sql`).
  Anyone with the code can change your pet, so treat it like a password. Open the app once with
  `#code=YOUR-CODE` on the end of the address and it remembers it.
- **From a picture:** a dark animal on a light background is cropped, shrunk to 32 x 24 by averaging,
  thresholded and cleaned up (specks removed, one-pixel holes filled). Frame 2 is derived from frame 1
  by dropping the rear third one pixel (a tail wag), so a pet is always the same pet in both frames.
- **Preview:** `src/scene.js` is a line-for-line port of the firmware's drawing code, so the preview shows
  what the OLED will show.

## Run it

```
npm install
npm run dev      # http://localhost:5173
npm test         # sprite encoding + picture pipeline
npm run build    # writes /docs, which GitHub Pages serves
```

To use your own backend: create a Supabase project, run `supabase/schema.sql`, and put its URL and public
(anon) key in `src/config.js` and in the aquarium's `config.h`.

## Optional: AI generation

`api/generate.js` is a serverless function that turns "a sleepy orange cat" into a black side-view silhouette
using an image model; the app then runs the same picture pipeline on it. The model's API key lives only in
the function's environment, never in the browser. Set `GENERATE_URL` in `src/config.js` once it is deployed.
