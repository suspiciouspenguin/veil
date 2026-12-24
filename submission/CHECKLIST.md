# SLAY HACKS submission checklist

**Check the submission window first.** The [official schedule](https://slayy-hacks.devpost.com/details/dates) ends submissions on December 25, 2026 at 5 p.m. EST, which is December 26 at 3:30 a.m. IST. Section 2 of the [rules](https://slayy-hacks.devpost.com/rules) mentions December 7. Check the signed-in submission form immediately and verify any conflict with the organizers. The [event page](https://slayy-hacks.devpost.com/) lists student status, age and geographic eligibility conditions.

## Prepare the entry

- [ ] Confirm eligibility, team details, credit and rights to every submitted asset. Describe your own contribution accurately and retain the development disclosure. Review any current requirements for AI-assisted work.
- [ ] Run the app and rehearse the demo below. Try an image you have permission to use. A short [pilot with volunteers](PILOT.md) can add first-hand evidence if time permits.
- [x] Publish the [GitHub source](https://github.com/suspiciouspenguin/veil) with the README, lockfile, model, tests, sample provenance and license notices.
- [x] Deploy the [live app](https://suspiciouspenguin.github.io/veil/) over HTTPS.
- [x] Host the [captioned demo](https://suspiciouspenguin.github.io/veil/demo/) and [MP4](https://suspiciouspenguin.github.io/veil/demo/Veil-demo.mp4). The video runs for 2 minutes 11 seconds and includes English narration generated locally with Kokoro, on-screen captions and a [transcript](captions.md).
- [ ] If the submission form requires a particular video platform, upload the MP4 there. Test the hosted QR flow on the phones you intend to use.
- [ ] Adapt the [entry text](DEVPOST.md) and add the actual app, source and video URLs. If the live app is unavailable, the brief allows a demo video. Lead with the [cover](cover.png), [two copies](screenshots/03-both-copies.png), [individual choice](screenshots/04-choice.png) and [mobile view](screenshots/05-mobile.png).
- [ ] Check every link again in the final entry. Submit through Devpost and save confirmation.

## Live demo

**Open with the problem.** “Would you say yes to the group chat if that also put you on the college’s public page?”

**Show the answer.** Switch audiences. Point out the friend on the left. Choose **Collect choices** to clear the examples. Let a judge pick **Group chat only** for the first person. Leave the others unanswered.

**Show the files.** Click **Check & Export**. Compare the two copies. Change the first choice to **Keep me covered** and check again. Emphasize that earlier downloads cannot be recalled.

**Close with evidence.** “In 238 test images with a cover, we changed one covered pixel per image. The checker caught all 238 changes. It can verify a cover wherever we draw one. It can still miss a face we never found.”

**Optional technical demonstration.** In **Redact**, set Pixelate to 50% on the street sample and press **Export image**. The face detector can still find all three. Press **Try stronger masks**. Explain why a lower detection count still calls for human review.

## Questions judges may ask

**Why would students use this?** One club photo can have different rules for different audiences. The organizer can collect each answer beside the correct face and produce both copies without redoing the edits. Adoption and time savings still need testing.

**Can the photographer cheat?** Yes. The design assumes trust. Anyone with the QR can see the possible codes and the photographer can change the answers. The code associates an answer with an open question. It cannot authenticate a person or enforce sharing after download.

**Why run the same detector again?** It can find something unexpected in the final file. Both passes can miss the same detail. A separate pixel comparison checks known private boxes independently of detection. It uses the same cover drawing code on a blank background.

**What did you actually measure?** The [results](permission-matrix.csv) cover 256 files generated from one synthetic picture. No participant study or real-world detection benchmark has been completed.

**Can you show it works offline?** After the first production cache finishes, disable the network and reload. Use the pass-the-device option. A new phone needs access to the guest page.

**What does the AI decide?** YuNet proposes face boxes and Tesseract reads text. The app never infers permission or matches a face to a named identity. It uses explicit replies to determine which boxes to cover.
