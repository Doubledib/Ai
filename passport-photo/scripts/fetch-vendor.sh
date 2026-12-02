#!/usr/bin/env bash
# Downloads the on-device face detection engine and models into passport-photo/vendor/.
# Optional: without vendor/ the app loads the same files from jsdelivr and Google's model bucket.
set -euo pipefail
# Model files get a .wasm name only so static hosts with a short type list will serve them.
cd "$(dirname "$0")/.."
V=0.10.14
mkdir -p vendor/wasm
tmp=$(mktemp -d)
(cd "$tmp" && npm pack "@mediapipe/tasks-vision@$V" >/dev/null && tar xzf "mediapipe-tasks-vision-$V.tgz")
cp "$tmp/package/vision_bundle.mjs" vendor/
cp "$tmp/package/wasm/vision_wasm_internal.js" "$tmp/package/wasm/vision_wasm_internal.wasm" vendor/wasm/
curl -sSfL -o vendor/face_landmarker.model.wasm https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
curl -sSfL -o vendor/selfie_segmenter.model.wasm https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite
rm -rf "$tmp"
echo "vendor/ ready"
