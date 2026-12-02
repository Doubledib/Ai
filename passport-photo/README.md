# US Passport Photo

A one-page web app for making US passport photos on a phone. All processing happens in the browser and nothing is uploaded.

- Take a photo with the phone camera or pick one from your library
- Finds your face (MediaPipe Face Landmarker), levels the eyes, crops to the State Department template: head 50–69% of the frame, eyes 56–69% from the bottom
- Optionally replaces the background with plain white (MediaPipe selfie segmentation)
- 13 live checks plus a self-confirm list
- Exports a 1200 or 600 px JPEG for online renewal (54 KB–10 MB, 2 in at its DPI) and a 4 × 6 in print sheet at 300 DPI with 2 or 6 photos

## Run it

```bash
./scripts/fetch-vendor.sh      # optional: host the engine and models yourself (about 13 MB)
python3 -m http.server 8000    # from this folder, then open http://localhost:8000
```

Without `vendor/`, the app loads the same engine from jsdelivr and the models from Google's model bucket. Any static host works (GitHub Pages, Netlify). Use HTTPS so the phone camera input works.

Market research and the reverse-engineered pipeline are in [`../docs/passport-photo-market-research.md`](../docs/passport-photo-market-research.md).
