# Veil

**“Yes to the group chat. Please keep me off the public page.”**

Veil helps a student club make two versions of one group photo. Each person can choose where their face appears. The browser applies the choices, reopens both PNGs and checks what is still visible. The original stays on the photographer’s device.

**[Try Veil](https://suspiciouspenguin.github.io/veil/)** · [Watch the demo](https://suspiciouspenguin.github.io/veil/demo/) · [Transcript](submission/captions.md) · [Test results](submission/permission-matrix.csv) · [Pilot plan](submission/PILOT.md)

![Two approved faces in the group chat and one approved face in the public post](submission/screenshots/03-both-copies.png)

## Try the group photo

1. Switch between **Public post** and **Group chat**. The synthetic street photo has three example responses. Watch the person on the left.
2. Choose **Collect choices** to clear the examples. Tap a face and pass the device to that person. With their permission, try **Group chat only**. Unanswered faces stay covered. Imported photos always start without answers.
3. For an in-person reply on another screen, choose **Answer on another phone** and show the person their picture on the host device. On localhost use **Open response page** to try the guest view in another tab. For a phone, use a site that the phone can reach. Type the guest's six-digit reply into the open request.
4. Draw an extra cover over a distinguishing detail. Choose **Check & export** and inspect both copies. Download only the files you intend to share. The filenames distinguish the audiences.

| Choice for a detected face | Group chat | Public post |
| --- | --- | --- |
| No answer yet | Covered | Covered |
| Keep me covered | Covered | Covered |
| Group chat only | Visible | Covered |
| Both versions | Visible | Visible |

A manual cover or overlapping mask may still cover part of an approved face. Detected text and codes stay covered in both copies. Use **Group photo** for this workflow. **Redact** is a separate manual editor with independent settings.

## What the tests establish

On one synthetic photo with three separated faces, there are 4³ = 64 possible response combinations. [The test script](tools/matrix.mjs) scans once, then encodes and decodes two audiences and two cover styles for each combination in Chromium.

| Check | Result |
| --- | ---: |
| Every visible face box matched the source and every private box matched the reference cover | 256/256 PNGs |
| Encoded header passed the metadata check | 256/256 PNGs |
| A one-bit change in one covered pixel was rejected after decoding | 238/238 applicable cases |

The remaining 18 outputs had no covered boxes. The [full CSV](submission/permission-matrix.csv) tests rendering for known boxes. It does not estimate detection accuracy, resistance to identification, how people use the app, or whether they agreed to be photographed.

## Run

Use Node.js 22.13 or later in the 22.x line, npm and a current Chromium browser. Tested on Linux with Node 22.23.1 and Chromium 161. No API key, backend or environment file is needed.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. To test offline mode, use the production build instead.

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

Open [the production preview](http://127.0.0.1:4173/). On the first visit, let the service worker finish installing. You can check its state in browser developer tools. Then go offline and reload. The service worker caches the app, models, fonts, license notices and synthetic samples only. The installation needs network access once. If your npm configuration disables install scripts, run `node tools/assets.mjs` after installing.

## Try the separate Redact editor

1. Choose **Redact**, open the street sample and leave all three switches enabled. Set **Pixelate** strength to **50%**.
2. Click **Export image**. Veil encodes, reopens and scans the same file it will offer for download.
3. Click **Try stronger masks** to iterate, or **Cover all with solid & recheck** for opaque coverage.
4. Back in the editor, choose **Sample → Event pass**. Click **Compare** to drag the divider and review the five masked regions. Add a custom mask over the title if the event name is private.
5. Drop, paste or choose your own image. Use **Draw mask** for anything missed. Click the eye icon to hide guides. The guides, labels and original thumbnails stay out of the export.

| On the same synthetic image | 50% pixelation | 65% | 80% |
| --- | ---: | ---: | ---: |
| Masks applied | 3 | 3 | 3 |
| Regions detected in exported PNG | 3 | 1 | 0 |

The [19-setting experiment](submission/measurements.csv) measures detector responses on **one image**. It cannot establish anonymity, model accuracy or a universally safe strength. In particular, the predicted boxes can shift as surrounding pixels change. No identity matching is performed.

## How it works

- **Local inference.** [YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) runs in a Web Worker with ONNX Runtime Web. [The worker](src/vision.worker.ts) letterboxes into a 640 × 640 BGR tensor, decodes three stride heads, scores boxes and merges overlaps. For sources over 1,000 px on the long edge it adds four overlapping crops. The [OpenCV detector implementation](https://github.com/opencv/opencv/blob/4.x/modules/objdetect/src/face_detect.cpp) documents the output format.
- **Text and codes.** [Tesseract.js](https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md) runs the English LSTM in sparse-text mode. Veil groups by line and uses simpler patterns for email and numeric hints. It filters short and low-confidence results. [ZXing](https://github.com/Sec-ant/zxing-wasm) returns barcode and QR bounds. Veil retains geometry and labels in the editor, discards decoded strings, and never opens a code's destination.
- **Choices.** [A small visibility rule](src/permission.ts) checks the face, its answer and the intended audience. An unanswered face stays hidden. [QR replies](src/Ask.tsx) encode the person number and three random six-digit options in the URL fragment. The guest reads one code back. Anyone who sees the QR has access to all three codes. Closing the request invalidates them on the host. There is no server collecting replies. Browser history can retain the link.
- **Opaque covers.** [The group renderer](src/groupPixels.ts) fills every private rectangle before drawing any sticker. It reopens the actual PNG, checks its metadata structure, and compares all four channels of every pixel in each private rectangle with a cover rendered on a blank background. Both renders share the same cover drawing function. This detects a mismatch within the chosen bounds. It cannot validate where those bounds should have been.
- **Group export.** [The review dialog](src/GroupExport.tsx) scans both PNGs again. Each approved region can explain one detected face where intersection over union exceeds 0.5. Other detections need review and can be covered in both copies. Failed checks block the affected download. A separate acknowledgement is required for each copy.

### Redact mode

- **Human review.** Masks are suggestions. People can enable, disable or add regions and select a global style. Changes have a 50-step in-memory history. The original stays available for comparison while the tab is open. Loading another image resets edits.
- **Pixel output.** [Canvas rendering](src/pixels.ts) paints over the original. Pixelate downsamples each selected area. Blur smooths a downsampled version. Solid paints opaque pixels. Output is flattened, given a generic filename and encoded as PNG or JPEG.
- **File check.** [The export dialog](src/Dialogs.tsx) checks headers of the newly encoded file for metadata segments, decodes it, repeats detection and adds known uncovered suggestions. Each applicable strength test increments by 15 points with an initial floor of 50 and cap of 100. It stops when there are no more matching face hits, when it reaches 100, or when another issue requires review. The preview and download share the same blob. Incomplete scans and outstanding findings require explicit review. A failed metadata check blocks download.

## Boundaries

- Designed for people standing together with a trusted photographer. Ask before taking a picture. The host can change the answers. The app cannot verify identity or prevent resharing. Only this session's future exports change when a choice changes. Earlier downloads and the original are outside the app's control. Reloading clears the current session.

- Designed for JPG, PNG and WebP still images up to 32 MiB. Veil flattens transparency onto white and handles only a still frame. Images exceeding 4,096 px on the long side or 12 megapixels are reduced before editing. Large source images may still exhaust mobile memory while decoding.
- The production build needs a modern browser with Web Workers, OffscreenCanvas and WebAssembly SIMD. Offline reload requires HTTPS or localhost, available storage and a successful first cache. The approximately 25 MB uncompressed distribution includes the engines. Deployment hosts can log ordinary asset requests. Veil sends no image, OCR transcript, filename or code payload to a server and includes no analytics.
- The editor displays original crops and comparison views. Avoid screen sharing sensitive inputs. Veil cannot prevent disclosure via screenshots, browser extensions or compromised devices. This is a prototype, not a guarantee of anonymity or secure erasure.
- Both scans use the same models. Misses can repeat, and the models can also flag harmless content. Scores are model estimates, not calibrated privacy probabilities. Small, rotated, low-contrast, handwritten or non-English text and occluded faces can be missed. Location, clothing and context may still identify people. The header check targets fresh browser-encoded files and is not a general-purpose file sanitizer.
- Use solid masks and inspect the entire result. Obtain consent before publishing. If the remaining risk is unacceptable, keep the photo private.

## Verification and deployment

```sh
npm test
npx playwright install chromium
npm run build
npm run test:browser
npm run matrix
```

The browser suite starts a separate preview on port 4192. It exercises audience-specific exports, imported photos with no preselected answers, actual QR decoding and replies between two browser contexts, model failures, automatic and manual repair, metadata removal, offline reload with networking disabled, file input, QR and text detection, a missing model, undo and redo, mobile layouts and corrupt input. The matrix test uses port 4197 and replaces the results CSV.

To regenerate [measurements](submission/measurements.csv), start the production preview on port 4173, then run `npm run measure`. The same preview supports `npm run screenshots` and `npm run demo`. Recording uses Playwright and FFmpeg with the libopenh264 encoder and takes a little over two minutes. These commands replace their respective demo assets. The recording command creates a silent screen capture and overwrites the narrated video and its transcript. Back up both files first.

Pushing to the default branch (main) runs [the Pages workflow](.github/workflows/pages.yml). It installs the locked dependencies, runs unit tests, builds the app and publishes the site and demo. The demo files are excluded from the offline app cache.

Deploy the **contents** of `dist/` to a static HTTPS host with `index.html` at the site root or the root of a subdirectory. Serve WASM as `application/wasm`. Preserve relative paths and filenames. The app requires HTTP serving, so double-clicking `index.html` from disk will not work.

## Credits and provenance

The [YuNet license](public/models/YUNET-LICENSE.txt) accompanies the pinned [2023 March model](https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx). Its SHA-256 is `8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4`. See [third-party notices](public/licenses/) and [asset staging](tools/assets.mjs) for runtime, OCR, code reader, React, icon and font licenses. The English weights are from `@tesseract.js-data/eng` 4.0.0_best_int. The app uses pretrained models without retraining.

OpenAI Codex generated this implementation, tests, documentation and demonstration automation. The street image is synthetic, generated with the built-in OpenAI image tool. See the [prompt and provenance](submission/sample-photo.md). The [sample generator](tools/samples.mjs) creates a fictional pass, and inserts a test GPS tag into the street sample. The demo video is a scripted screen recording of Veil with a caption strip and pointer. The guest view runs in a second frame within the browser. The demo uses English narration synthesized locally with Kokoro (af_heart).
