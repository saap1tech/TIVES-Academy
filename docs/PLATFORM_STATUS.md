# TIVES Academy implementation status

The Academy home opens at [TIVES Academy](http://127.0.0.1:8784/); its Lab link opens `/lab.html`. Lesson lab links walk to the assigned bench. The Lab, Classroom and local Studio share an animated, text-only TIVES Academy wordmark. The staged Open edX theme changes branding and uses the native layout and styles.

| Phase | Implemented and checked on the Mac | Remaining acceptance work |
| --- | --- | --- |
| P0 Foundation | Tutor plugin, native theme assets, JWT gateway code and deterministic HTML and interactive OLX archives for the bundled courses. Tutor image staging copies the built XBlocks and theme. | Create and pin the four Open edX forks, deploy Tutor, import in Studio and verify signed-in dashboard and real Qwen3 and Kokoro through the gateway. |
| P1 Classroom | Live Board, captions, transcript, notes, saved position, interactive fitting and perceptron, and segment-timed 3D gestures. Includes hosted XBlock grade and resume handlers. | Test with the LMS footer, grades, Workbench and resume. Full-bleed learning MFE integration and KaTeX remain open. |
| P2 Board recording | The shared SVG renderer produces H.264 recordings with posters, element manifests and byte-range seeking. The optional `Tives.Board` adapter uses Najm `fb1b4f0` for left-to-right lesson frames. It rendered all 13 segments of `ai-2-2` and `sc-0-1` in caption-only smoke tests with verified cache hits. | Verify the Najm adapter on Linux with live Kokoro timing, use glyph paths for math, run the full parity suite, and connect the native Studio publication event. |
| P3 Tutor | Scoped lesson retrieval, citations, validated board sketches, check hints before revealing solutions, open-response rubric scaffold and sentence voice queue. Local tests cover invalid citations and the active check gate. | Run with Qwen3, BGE-M3, reranker and Qdrant. Curate the evaluation set, run the quality gates and measure first-word latency and interruption with live TTS. |
| P4 Lab | Direct Lab entry and CVD tour link checked in Safari. The bridge transfers saved runs for a collapsible Classroom plot. Hosted XBlocks store lab evidence and regrade submitted protocol records. Failed capstone debriefs link to the board. | Run a complete measured CVD tour and capstone in the deployed LMS, verify grades and completion, migrate existing learner records and issue a native certificate with approved artwork. |
| P5 Authoring and review | The local Studio creates and edits drafts, previews Fahim, requires approval, bakes, and publishes the matching revision. Verified a real bake and published video seek with a test-only draft. Includes the DeepTutor handoff converter, activity counts, mastery review links and a pyBKT fitting command. | Wire native authoring and learner dashboard slots, connect Aspects, fit pyBKT on approved learner data and verify the DeepTutor installation and handoff. |
| P6 Arabic and upgrade | Arabic RTL lesson exported to OLX and opened and played in Safari. The local and hosted voice paths accept an Arabic WAV provider. Body language and reduced-motion options are retained. | Verify the actual Arabic voice, audit accessibility and performance in the LMS, and rehearse the Willow rebase against the pinned forks. |

## Linux workstation handoff

| Address | Service |
| --- | --- |
| `localhost:8008` | Qwen3-8B-AWQ, OpenAI-compatible chat endpoint |
| `localhost:8009` | Kokoro English WAV endpoint |
| `localhost:8010` | Board render queue and media |
| `localhost:8011` | Course-grounded tutor and protocol evaluator |
| `127.0.0.1:8784` | Local Academy, Lab and Studio |

The Mac preview has Node, ImageMagick, FFmpeg and a verified build against the pinned Najm revision. Verify live Qwen, Kokoro, and Docker on the Linux deployment. See the [Tutor build, import and service configuration](../openedx/README.md) and [fork inputs](../openedx/forks.toml).

Studio publishes local lessons under `dist/published` and stores matching recordings under `dist/baked`. Copy approved releases with their exact recordings when moving environments. The selected voice and retrieval services are configured on the destination host. Calibration accepts a pseudonymous CSV with `learner`, `objective`, `position` and `correct` columns via `python3 tools/fit-mastery.py responses.csv`. A DeepTutor handoff is a JSON object with `lesson`, `id`, `title` and `segments`, where each segment has `say`, `board` and `cite`. `python3 tools/import-deeptutor.py handoff.json output.json` validates the citations and board actions and writes a draft script for review.

The learner home features the published [Neural Networks: From Farm Data to Hidden Space](../courses/neural-networks-from-farms/course.json), adapted from Rock's animated three-chapter demo. Its lessons use timed BoardScript reveals, a draggable perceptron boundary and an activation explorer. Use the [Dify/Rock/Najm generation prompt](COURSE_GENERATION_PROMPT.md) to draft additional source-grounded courses.
