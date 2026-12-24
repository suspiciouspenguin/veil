# Veil — One photo, two audiences

## Elevator pitch

Veil turns one group photo into a chat copy and a public copy. Each person chooses where to appear. AI checks both files on the photographer’s device.

[Try Veil](https://suspiciouspenguin.github.io/veil/) · [Watch the demo](https://suspiciouspenguin.github.io/veil/demo/) · [Source code](https://github.com/suspiciouspenguin/veil)

## The problem

“Yes to the group chat. Please keep me off the public page.”

A club photographer has one photo, three friends and two places to share it. One friend wants a copy for the group. One is happy to appear everywhere. A third wants to stay covered. The photographer now has to remember three answers, edit twice and send the right file to the right place. One slip can put someone on a public page against their wishes.

## What Veil does

Tap a face and pass the device to that person. They can choose to stay covered, appear only in the group chat or appear in both versions. They can also answer in person on their own phone using a QR code. An unanswered face stays covered.

Switch audiences and watch the photo change. A cover drawn over a name badge or a distinctive shirt applies to both versions. Veil makes two clearly named PNGs, opens them again and checks them before download.

## Why choose it?

A photographer can already hide a face in a photo editor. The harder part is keeping track of who said yes to which audience. Veil puts the question beside each face and applies the answers to both files in a single session. A small club can use it at the end of an event without a roster, reference selfies, cloud storage or member accounts.

## Try it in 45 seconds

1. Switch from **Public post** to **Group chat**. Look at the friend on the left. The synthetic photo starts with example answers.
2. Select **Collect choices** and give the first person **Group chat only**. Leave the others unanswered.
3. Choose **Check & export**. See one face visible in the chat and zero in public.
4. Close the review, change that person’s choice to **Keep me covered** and check again. Both copies now cover all three people.

## How it works

YuNet detects face locations locally using ONNX Runtime Web. For larger photos, the browser combines a full-frame scan with four overlapping crops. Tesseract reads printed English text and ZXing detects QR codes and barcodes. Veil covers detected text and codes in both copies. The models locate details. People decide what may be shared.

A QR request contains a person number and three temporary reply codes in the URL fragment. The guest checks the original on the photographer’s screen and shows one code back. The host enters it. The photo stays on the host device. The video shows the guest page alongside the host in the same browser. Another phone needs a reachable site.

## The difficult part

Finding a face in the finished picture can be perfectly correct. Veil has to distinguish an expected face from one that should still be covered. It matches each new detection to at most one approved region by overlap. Unexpected detections block that download and can be covered in both files.

The detector can also miss a face twice. So Veil reopens the actual PNG and compares every pixel in each private rectangle with a cover drawn on a blank background. It also checks the file for original metadata and asks the photographer to review each copy.

## What we tested

On the included synthetic photo, three people with four possible states each give 64 answer combinations. With two audiences and two cover styles, the test creates 256 PNGs. All 256 matched the expected visibility and passed the cover and metadata checks.

Of those, 238 had a covered area. Changing one bit of one covered pixel in each decoded image triggered the check in all 238 cases. The test script and complete results are in the repository. This tests known regions on one photo. Detection accuracy on real groups remains unmeasured.

The separate Redact editor shows why the group tool uses opaque covers. On the same sample, the face detector still found all three faces under 50% pixelation.

## Limits and next steps

Veil relies on a trusted photographer. Anyone who sees a QR can respond, the host can change choices and downloaded copies cannot be recalled. People can still be identified by location or clothing. Review the full image and withhold it if necessary.

The next test is a timed comparison with club organizers using their usual editor. The most important measure is how often a person appears in a copy they declined. Speed comes second.

## Built with

React, TypeScript, Vite, ONNX Runtime Web, YuNet, Tesseract.js, ZXing-C++, WebAssembly, Web Workers, Canvas, exifr, qrcode, service workers and Playwright.

## Development disclosure

OpenAI Codex generated the implementation, tests, demo automation and draft documentation. The English narration was synthesized locally with Kokoro. The street photo was generated with OpenAI image generation. The event pass contains fictional details. Veil uses pretrained models locally. No custom training or field study was performed.
