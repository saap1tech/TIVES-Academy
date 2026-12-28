# TIVES Academy on Open edX

TIVES targets Open edX Verawood and Tutor 22. The deployment uses the native Open edX theme with the TIVES Academy name. The standalone Classroom and virtual lab can run on macOS or Linux with Python 3 and the included browser build.

## Open the local Classroom

Run `python3 serve.py` from the project root and open the [Academy home](http://127.0.0.1:8784/), [Fitting a line](http://127.0.0.1:8784/academy.html?lesson=ai-2-2), the [3D lab floor](http://127.0.0.1:8784/lab.html), or [local Studio](http://127.0.0.1:8784/author.html). The Academy home features the Rock-inspired neural-networks course and links to the separate Lab. The local defaults use `localhost:8008` for Qwen3, `localhost:8009` for Kokoro, `localhost:8010` for the board renderer and `localhost:8011` for the tutor. The browser can narrate while Kokoro is offline.

Start the board renderer and tutor in separate terminals from the project root.

```sh
npm ci
npm run build
python3 -m board.service --port 8010
```

```sh
python3 -m academy.tutor_server --port 8011
```

The loopback renderer requires Node 22+, ImageMagick, a Unicode font and FFmpeg with libx264. Use `TIVES_BOARD_FONT` to select the font file. `python3 tools/bake.py ai-1-1` records the whiteboard with Kokoro timing. Add `--captions-only` when the voice service is offline. `TIVES_ARABIC_TTS_URL` accepts an HTTP service that implements the same WAV endpoint. Add `TIVES_EMBEDDING_URL`, `TIVES_RERANK_URL` and `TIVES_QDRANT_URL` when those services are ready. Run `python3 tools/index-courses.py` to populate the hybrid index.

[Platform implementation and verification](../docs/PLATFORM_STATUS.md) records the phase gates for the Mac preview and the workstation.

### Use Najm for lesson recordings

The board service can run the Najm rasterizer and keep its existing HTTP address on port 8010. Build the adapter from the Academy checkout using your Najm checkout at `fb1b4f0a3fa633263b93fdbdea085c2a17cc05bc`.

```sh
"$HOME/.local/share/tives-najm-sdk/dotnet" publish board/Tives.Board/Tives.Board.csproj \
  -c Release -p:NajmRoot="$HOME/src/Najm" -o "$PWD/dist/tives-najm"
```

Set the following on the board service. If you use `tives-board.service`, add these values to its environment file, then restart the service. Use the absolute path to your installed .NET executable and published DLL.

```sh
TIVES_DOTNET=/home/YOUR_USER/.local/share/tives-najm-sdk/dotnet
TIVES_BOARD_NAJM_DLL=/home/YOUR_USER/TIVES-Academy/dist/tives-najm/Tives.Board.dll
```

Check that `/health` reports `tives-najm-1`, then re-bake any lessons you want to play as Najm recordings. Re-baking keeps the lesson revision and uses a separate cache for the new renderer. Add `--captions-only` if Kokoro is unavailable.

```sh
curl -fsS http://127.0.0.1:8010/health
python3 tools/bake.py ai-2-2
curl -fsS http://127.0.0.1:8784/api/academy/media/ai-2-2 | jq '{engine,job}'
```

The browser continues to use the live SVG board for interactive controls and Qwen's answer sketches. Right-to-left recordings use the SVG rasterizer to preserve text shaping. Keep ImageMagick available to bake them. The Open edX gateway uses the same Academy media endpoint, so enabling Najm needs no XBlock rebuild.

Fahim’s authored character is in `mascot/Fahim-Guide.blend`, with rig generation in `mascot/build_guide.py`. The amended `web/assets/guide.glb` ships the rigid crest. `npm run build` copies the asset and the Classroom presenter into the Open edX XBlock package.

## Build the course archives

Run from the Fahim workspace with Python 3.11 or later.

```sh
python3 tools/json2olx.py --output dist/olx
python3 tools/json2olx.py --interactive --output dist/olx-classroom
```

Use the interactive archives where the `tives-academy-xblocks` package is installed in the LMS and Studio. The plain OLX archives use native HTML for transcript and outline previews.

The default course keys are `course-v1:TIVES+intro-to-ai+draft` and `course-v1:TIVES+synthesis-characterization+draft`; the Rock-inspired course key is `course-v1:TIVES+neural-networks-from-farms+draft`. Set `--org` or `--run` when creating a separate delivery.

## Start a Tutor preview

Use a Docker host that can reach the workstation running Qwen3 and Kokoro. The URLs are server-side addresses reachable from the Tutor containers. The Qwen URL ends before `/v1` and the Kokoro URL ends before `/tts`. The two can stay unset while testing Studio. Update `TIVES_LLM_MODEL` if Qwen's model ID differs from `Qwen3-8B-AWQ`.

```sh
python3 -m venv .venv-tives
. .venv-tives/bin/activate
python -m pip install 'tutor[full]>=22,<23' -e openedx/tutor-plugin-tives
tutor plugins enable mfe tives
tutor config save \
  --set PLATFORM_NAME='TIVES Academy' \
  --set DOCKER_IMAGE_OPENEDX=tives-openedx:verawood \
  --set TIVES_LLM_URL=http://YOUR_AI_HOST:8008 \
  --set TIVES_TTS_URL=http://YOUR_AI_HOST:8009 \
  --set TIVES_TUTOR_URL=http://YOUR_AI_HOST:8011 \
  --set TIVES_NAJM_URL=http://YOUR_AI_HOST:8010

TIVES_TUTOR_ROOT="$(tutor config printroot)"
python3 tools/stage-openedx.py --tutor-root "$TIVES_TUTOR_ROOT"
mkdir -p "$TIVES_TUTOR_ROOT/data/tives-gateway"
sudo chown 10001 "$TIVES_TUTOR_ROOT/data/tives-gateway"
docker build -t "$(tutor config printvalue TIVES_GATEWAY_IMAGE)" gateway
mkdir -p "$HOME/.config/tives-academy"
cat > "$HOME/.config/tives-academy/buildkitd.toml" <<'EOF'
[worker.oci]
max-parallelism = 1
EOF
if docker buildx inspect tives-low-memory-1step >/dev/null 2>&1; then
  docker buildx use tives-low-memory-1step
else
  docker buildx create --use --name tives-low-memory-1step --driver docker-container \
    --config "$HOME/.config/tives-academy/buildkitd.toml"
fi
tutor images build openedx
tutor local launch
tutor local do settheme tives
```

Configure the preview's LMS and Studio domains and HTTPS in the launch prompts. The native Open edX theme carries the **TIVES Academy** text wordmark. The MFE configuration uses the themed, animated text assets. The Tutor plugin mounts the read/write gateway cache and sets the public name. Set `TIVES_TTS_REVISION` when replacing the voice model. If proxying on a nondefault port, set `TIVES_BROWSER_ORIGINS` to the comma-separated browser origins including port numbers. See [Tutor theme setup](https://docs.tutor.edly.io/developing/themes.html) and [Tutor XBlock development](https://docs.tutor.edly.io/developing/openedx.html).

Set `TIVES_LAB_ORIGIN` to an HTTPS origin serving the built `web/` files when embedding the Lab in an HTTPS LMS. For recordings, `TIVES_CLASSROOM_URL` points the server-side gateway at an upstream that exposes `/api/academy/media/`. The standalone renderer, tutor and preview bind to loopback. A Tutor container reaches them through a private host-side proxy or through equivalent upstream services. Configure the proxy to send loopback host headers to the standalone services and expose only the routes used by the containers. Keep the local Studio on loopback.

To import, create courses in Studio with organization `TIVES`, run `draft` and the course numbers below. Use **Tools → Import** on each new draft course.

| Course number | Archive |
| --- | --- |
| `intro-to-ai` | `dist/olx-classroom/intro-to-ai.tar.gz` |
| `synthesis-characterization` | `dist/olx-classroom/synthesis-characterization.tar.gz` |
| `neural-networks-from-farms` | `dist/olx-classroom/neural-networks-from-farms.tar.gz` |
| `arabic-intro` | `dist/olx-classroom/arabic-intro.tar.gz` |

Enroll a learner in each course. Verify the learner sees the courses on the dashboard and can open **Fitting a line: what is a loss?**, **The farm-yield puzzle**, and **Your first walk through the lab**.

## Verify the gateway

Sign in, then open `/api/ai/demo` on the LMS or MFE domain. The page shows the upstream statuses and can stream a sentence from Qwen3 and play the WAV from Kokoro. A request to `/api/ai/status` without the Open edX cookies must return 401. The gateway extracts the two cookie fragments and uses the LMS's JWT authentication on `/api/user/v1/me`. The request to the LMS carries only the JWT authorization header for authentication. A failed LMS connection prevents authenticated requests until it recovers.

The gateway runs one worker with per-learner rate limits and at most two concurrent voice requests per learner. The status route reports Board and Tutor separately when their optional health URLs have been configured. The AI connection check exercises transport. It is separate from the course-grounded teacher and Socratic policy in later phases.

## Connect the production forks

`forks.toml` identifies the upstream repositories and the desired branch. On the deployment host, confirm the named release ref in each upstream with `git ls-remote --tags <upstream> refs/tags/release/verawood.1`, then create the TIVES branch in the organization's fork. Add the four forks to the Academy Git checkout as submodules and commit the gitlinks. Configure Tutor's `EDX_PLATFORM_REPOSITORY` and `EDX_PLATFORM_VERSION` with the LMS fork URL and pinned commit. Set `TIVES_MFE_FORKS` to a mapping from `learning`, `learner-dashboard` and `authoring` to `repository` and `version` pairs using the fork HTTPS URLs and full commit SHAs. Leave the shared `frontend-base` dashboard replacement disabled while the legacy dashboard fork serves the route. Rebuild the `openedx` and `mfe` images before launch.

The local Tutor preview can use its upstream release defaults. Production uses the committed fork revisions and tracks direct changes in [PATCHES.md](PATCHES.md).

## Local checks

```sh
npm test
node tools/lint-lessons.mjs
python3 -m pip install -r gateway/requirements.txt
python3 -m unittest discover -s tests -p 'test_*.py'
```

The Python suite checks deterministic OLX exports, JWT cookie handling, the gateway's SSE and WAV paths and its failure responses. It uses simulated upstream responses and needs no Docker services. The lesson check resolves BoardScript timing with per-marker audio cues or an estimated fallback.
