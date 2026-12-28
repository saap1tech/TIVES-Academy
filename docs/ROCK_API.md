# Rock API for a second workstation

Rock's Qwen tutor and TTS are served by the Academy API on Ubuntu. They reuse the Rock request/response contract and are reachable to a trusted developer over an SSH local forward. Keep the Academy listener bound to loopback; do not expose the Qwen, Kokoro, board, tutor, or Studio ports directly to the LAN.

## Connect from the second PC

The second PC needs SSH access to Ubuntu as `student-tives03`. In one terminal, keep this tunnel open:

```bash
ssh -NT -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 \
  -L 127.0.0.1:8784:127.0.0.1:8784 \
  student-tives03@10.42.0.251
```

The machine now has the Rock service at `http://127.0.0.1:8784`. If `10.42.0.251` is not reachable from that PC, use the Ubuntu host's reachable address or ask its network administrator to provide a route. Do not replace the SSH tunnel with an unrestricted firewall opening.

For local Rock development, the bundled Vite `/api` proxy targets `http://127.0.0.1:8784` with `changeOrigin: true`. A separately hosted API can be selected at build time with `VITE_API_BASE=https://api.example.edu`; leave it unset for the same-origin proxy. The browser origin is normally `http://localhost:5173`.

Allow the Vite origin on Ubuntu for only the three Rock endpoints:

```bash
env_file="$HOME/.config/tives-academy/host.env"
sed -i -E '/^TIVES_ROCK_CLIENT_ORIGINS=/d' "$env_file"
printf '%s\n' 'TIVES_ROCK_CLIENT_ORIGINS=http://localhost:5173,http://127.0.0.1:5173' >> "$env_file"
chmod 600 "$env_file"
systemctl --user restart tives-web
```

The origin allowlist applies only to `/api/tutor/ask`, `/api/tutor/react`, and `/api/tts`. The SSH account remains the access control; the service itself stays private to Ubuntu loopback.

## Endpoints

All dynamic requests accept `locale` (`en` or `fr`, default `en`). JSON is used except that TTS returns WAV audio. New players send `unitId`, `chapterId`, `partId`, and `beatId`; the older `courseId` and `lessonId` names remain accepted for existing Rock clients. The backend checks that the requested part belongs to the chapter and unit. Rock board operations are validated against the published lesson and stage surface.

### `GET /api/health`

The boot-time service check returns `status`, `llm`, `rag`, `tts`, `model`, `defaultLocale`, and `locales`.

### `POST /api/tutor/ask`

Request:

```json
{
  "unitId": "neural-networks-from-farms",
  "chapterId": "rock-chapter-2",
  "partId": "rock-one-neuron",
  "beatId": "s5",
  "locale": "en",
  "beatTitle": "A neuron learns a straight boundary",
  "recentTranscript": ["The neuron adds a bias to its weighted input."],
  "question": "Why does this neuron use a straight boundary?",
  "history": [],
  "sceneState": {},
  "stageSurface": {"targets": ["weights", "bias", "decision-boundary"]}
}
```

Response shape:

```json
{
  "replyText": "...",
  "spokenText": "...",
  "citations": [],
  "actions": [{"type":"highlight","target":"decision-boundary","durationMs":3500}],
  "source": "pdf-rag",
  "locale": "en"
}
```

`actions` may contain only validated `highlight`, `clear_highlight`, `goto_beat`, `run_demo`, or `set_param` actions. Send the actual available IDs and parameter definitions in `stageSurface`.

### `POST /api/tutor/react`

Use `reactionStyle: "rule-check"` for Rock's hand-drawn boundary challenge. Include `courseId`, `lessonId`, `beatId`, `stepId` (`vertical`, `diagonal`, `circle`, or `complex`), and `userRule`. The result includes `spokenText`, `accepted`, `drawBoundary`, and `advance`.

For a milestone reaction, send `trigger: "milestone"` or `"struggle"` plus the same unit/chapter/part/beat fields. Optional `allowSilence`, `milestoneId`, `milestoneSummary`, `recentTranscript`, and `sceneState` are supported. The response contains `spokenText`, `silent`, `locale`, and validated stage `actions`.

### `POST /api/tts`

Request:

```json
{"text":"The line separates the two groups.","locale":"en","voice":"narrator"}
```

Response: `audio/wav`, synthesized by the configured workstation TTS service. `text` is limited to 1,600 characters.

When the Rock player runs in an iframe (for example `/rock/?embed=1&chapter=rock-chapter-2&part=rock-one-neuron&lang=fr`), it sends `tives-academy:progress`, `:complete`, `:score`, and `:saveState` messages to its parent. It saves the current scene/caption and reports progress at chapter boundaries; score messages are emitted only for scored interactions.

To embed it in an Open edX unit, add the `TIVES Lab` component, open its settings, choose **Rock animated course**, then select a chapter and language. The component stores this configuration (the matching part is selected automatically):

```json
{
  "player": "rock",
  "unitId": "neural-networks-from-farms",
  "chapterId": "rock-chapter-2",
  "partId": "rock-one-neuron",
  "locale": "en"
}
```

The XBlock checks message origin and lesson identity, stores learner progress/save state, and forwards completion and scores to Open edX.

## Examples from the second PC

Keep the SSH tunnel open. These requests run on the second PC and reach Ubuntu through its loopback forward. The `Origin` header makes curl behave like a same-origin request. For browser calls from Vite, configure the `localhost:5173` origin above and use the Vite `/api` proxy.

### Ask Qwen about the current lesson

```bash
curl -fsS http://127.0.0.1:8784/api/tutor/ask \
  -H 'Origin: http://127.0.0.1:8784' \
  -H 'Content-Type: application/json' \
  -d '{
    "courseId":"neural-networks-from-farms",
    "lessonId":"rock-one-neuron",
    "beatId":"beat-2.4",
    "question":"What does the bias change?",
    "recentTranscript":["The neuron adds a bias to its weighted input."],
    "sceneState":{}
  }' | jq .
```

### Ask Fahim to evaluate a drawn rule

`stepId` may be `vertical`, `diagonal`, `circle`, or `complex`.

```bash
curl -fsS http://127.0.0.1:8784/api/tutor/react \
  -H 'Origin: http://127.0.0.1:8784' \
  -H 'Content-Type: application/json' \
  -d '{
    "courseId":"neural-networks-from-farms",
    "lessonId":"rock-farm-problem",
    "beatId":"beat-1.2",
    "reactionStyle":"rule-check",
    "stepId":"vertical",
    "userRule":"A vertical temperature cutoff separates the cooler Good farms from the hotter Poor farms."
  }' | jq .
```

### Request a milestone or struggle reaction

Set `trigger` to `milestone` or `struggle`.

```bash
curl -fsS http://127.0.0.1:8784/api/tutor/react \
  -H 'Origin: http://127.0.0.1:8784' \
  -H 'Content-Type: application/json' \
  -d '{
    "courseId":"neural-networks-from-farms",
    "lessonId":"rock-one-neuron",
    "beatId":"beat-2.4",
    "trigger":"milestone",
    "sceneState":{}
  }' | jq .
```

### Generate and play narrator audio

TTS returns WAV bytes, not JSON:

```bash
curl -fsS http://127.0.0.1:8784/api/tts \
  -H 'Origin: http://127.0.0.1:8784' \
  -H 'Content-Type: application/json' \
  -d '{"text":"Hello from Fahim.","voice":"narrator"}' \
  -o /tmp/rock-tts.wav
file /tmp/rock-tts.wav
ffplay -autoexit -nodisp /tmp/rock-tts.wav
```

Keep `courseId`, `lessonId`, and `beatId` aligned with the lesson and scene shown in the workbench. The Rock UI uses the same endpoints and sends its live scene context with tutor questions.
