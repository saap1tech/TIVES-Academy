# TIVES Academy Linux setup with Qwen, Kokoro and Najm

Use this handoff for your Mac, Ubuntu host, and workstation. The source checkout on your Mac contains the Academy changes and the Rock-inspired course. Copy it to Ubuntu with `rsync`; this leaves the remote `.git`, `.env`, virtual environment, dependencies, and generated `dist` releases in place. The workstation keeps Qwen, Kokoro, and Dify. Najm and the Academy services run on Ubuntu.

## 0. Connect and forward services

### Mac terminal 1: copy this workspace and open Ubuntu

Run from your Mac. This installs `rsync` on Ubuntu only if it is missing, then creates the target folder.

~~~bash
ssh student-tives03@10.42.0.251 'command -v rsync >/dev/null 2>&1 || { sudo apt-get update && sudo apt-get install -y rsync; }; mkdir -p "$HOME/src/TIVES-Academy"'
rsync -av \
  --exclude='.git/' --exclude='node_modules/' --exclude='.venv-tives/' \
  --exclude='dist/' --exclude='__pycache__/' --exclude='.env' --exclude='.DS_Store' \
  --exclude='**/bin/' --exclude='**/obj/' \
  /Users/developer/development/Fahim/ \
  student-tives03@10.42.0.251:src/TIVES-Academy/
ssh student-tives03@10.42.0.251
~~~

The source tree now lives at **`$HOME/src/TIVES-Academy`** on Ubuntu. The manually synced Ubuntu folder may not have a `.git` directory, so Git revision commands there are not required. Do not run the kit patch after this copy: the Mac workspace already contains those Academy changes.

Your transcript shows that .NET 10.0.111 and the Python environment are already installed, and the source was previously copied once. You do not need to reinstall the SDK or recreate the learner account. This sync refreshes the source while preserving the Ubuntu `.git`, `.env`, virtual environment, `dist`, and nested .NET build folders.

### Ubuntu terminal 1: open the workstation forwards

Keep this terminal open while Academy is using Qwen, Kokoro, and Dify. The ports are bound to Ubuntu loopback only.

~~~bash
ssh -NT -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
  -L 127.0.0.1:8008:127.0.0.1:8008 \
  -L 127.0.0.1:8009:127.0.0.1:8009 \
  -L 127.0.0.1:8180:127.0.0.1:8180 \
  tivesuser@192.168.158.46
~~~

### Mac terminal 2: open private browser forwards

After the Ubuntu-to-workstation tunnel is running, keep this second Mac terminal open. It makes the Academy and Dify screens available only on your Mac at loopback addresses.

~~~bash
ssh -NT -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
  -L 127.0.0.1:8784:127.0.0.1:8784 \
  -L 127.0.0.1:8180:127.0.0.1:8180 \
  student-tives03@10.42.0.251
~~~

Open **http://127.0.0.1:8180/install** for Dify and **http://127.0.0.1:8784/** for the Academy home screen on your Mac.

| Address on Linux | Service |
| --- | --- |
| 127.0.0.1:8008 | Qwen chat API through SSH |
| 127.0.0.1:8009 | Kokoro WAV API through SSH |
| 127.0.0.1:8010 | TIVES Python board service |
| 127.0.0.1:8011 | TIVES course tutor and protocol grader |
| 127.0.0.1:8784 | TIVES classroom, virtual lab and local authoring |
| local.openedx.io | Open edX LMS after installing Tutor |

## 1. Install prerequisites and build TIVES Academy

The package commands below are for Debian or Ubuntu. Use Python 3.11 or newer and Node 22 or newer. If you already use nvm, install and select Node 22. Otherwise install it from NodeSource:

~~~bash
nvm install 22
nvm use 22
~~~

~~~bash
curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/tives-nodesource-setup.sh
sudo -E bash /tmp/tives-nodesource-setup.sh
sudo apt-get install -y nodejs
~~~

[Node downloads](https://nodejs.org/en/download)

~~~bash
sudo apt-get update
sudo apt-get install -y git curl jq file rsync python3 python3-venv \
  ffmpeg imagemagick fonts-dejavu-core
cd "$HOME/src/TIVES-Academy"
test -f serve.py && test -f gateway/requirements.txt \
  && test -f courses/neural-networks-from-farms/course.json
python3 --version
node --version
python3 -m venv .venv-tives
. .venv-tives/bin/activate
python -m pip install -r gateway/requirements.txt
npm ci --include=dev
npm run build
cd rock-workbench
npm ci
npm run build
cd ..
~~~

The build produces the protocol grader and stages browser assets for the XBlocks. The board service calls ImageMagick 7's **magick** executable. Check both tools before baking lessons. If your distro only ships ImageMagick 6's **convert**, install ImageMagick 7. The troubleshooting section also gives a board-only SVG rasterizer for systems where ImageMagick blocks SVG delegates. [ImageMagick Linux installation](https://imagemagick.org/download/)

~~~bash
magick -version
ffmpeg -hide_banner -encoders 2>/dev/null | grep -w libx264
~~~

## 2. Verify the existing SSH forwards

~~~bash
curl --noproxy '*' -fsS --max-time 10 http://127.0.0.1:8008/v1/models | jq -r '.data[].id'
curl --noproxy '*' -fsS --max-time 10 http://127.0.0.1:8009/health | jq .
~~~

Copy the exact model ID. The project defaults to **Qwen3-8B-AWQ**. The signed-in Open edX gateway expects the exact ID in the models response and **{"status":"ready"}** from Kokoro's health endpoint.

~~~bash
read -r -p 'Paste the Qwen model ID: ' model_id
curl --noproxy '*' -fsS http://127.0.0.1:8008/v1/models |
  jq -e --arg id "$model_id" 'any(.data[]; .id == $id)'

jq -n --arg model "$model_id" \
  '{model:$model,messages:[{role:"user",content:"Say hello to the class in one sentence."}],max_tokens:128,chat_template_kwargs:{enable_thinking:false}}' |
  curl --noproxy '*' -fsS --max-time 90 -H 'Content-Type: application/json' \
    --data-binary @- http://127.0.0.1:8008/v1/chat/completions |
  jq -er '.choices[0].message.content | select(type == "string" and length > 0)'

curl --noproxy '*' -fsS --max-time 45 -H 'Content-Type: application/json' \
  -d '{"text":"Welcome to the lab.","voice":"af_heart","speed":1}' \
  http://127.0.0.1:8009/tts -o /tmp/tives-kokoro.wav
ffprobe -v error -show_entries format=format_name,duration \
  -of default=nw=1 /tmp/tives-kokoro.wav
~~~

Expect readable text and a WAV with a positive duration. If you receive HTTP 401 directly from the workstation forward, this revision needs a server-side adapter that supplies the required upstream credential or a client code change. The Qwen and Kokoro requests in this revision carry no upstream authentication header.

If the forwards are down, reconnect using your existing SSH alias and any jump-host settings. Keep this separate terminal running, then repeat the checks. [OpenSSH local forwarding](https://man.openbsd.org/ssh.1)

~~~bash
read -r -p 'Workstation SSH alias or user@host: ' workstation
ssh -NT -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
  -L 127.0.0.1:8008:127.0.0.1:8008 \
  -L 127.0.0.1:8009:127.0.0.1:8009 "$workstation"
~~~

## 3. Start the Academy, board and tutor on Linux

Run this settings block in the shell where you entered the model ID. The root .env file loads the Gemini keys. The workstation settings below are supplied in the process environment.

~~~bash
: "${model_id:?Repeat the model-ID prompt in step 2}"
mkdir -p "$HOME/.config/tives-academy"
cat > "$HOME/.config/tives-academy/host.env" <<EOF
TIVES_LLM_URL=http://127.0.0.1:8008
TIVES_LLM_MODEL=$model_id
TIVES_TTS_URL=http://127.0.0.1:8009
TIVES_TTS_VOICE=af_heart
TIVES_NAJM_URL=http://127.0.0.1:8010
TIVES_TUTOR_URL=http://127.0.0.1:8011
TIVES_BOARD_FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf
EOF
chmod 600 "$HOME/.config/tives-academy/host.env"
~~~

Open three Linux terminals. Run the following setup in each one.

~~~bash
cd "$HOME/src/TIVES-Academy"
. .venv-tives/bin/activate
set -a
. "$HOME/.config/tives-academy/host.env"
set +a
~~~

Run one command per terminal and keep them open.

| Terminal | Command |
| --- | --- |
| Board | python -m board.service --port 8010 |
| Tutor | python -m academy.tutor_server --port 8011 |
| Academy | python serve.py --port 8784 |

The previous terminal output already showed ports **8010** and **8011** in use. Check `systemctl --user status tives-board tives-tutor tives-web --no-pager` before starting foreground commands. If the user units exist, restart them after rebuilding the source. If they do not exist, stop the old foreground processes with **Ctrl+C** first, then start each service once.

Optional after the first successful run, use systemd user units to bring the services back at login. The units capture the PATH from your shell so Node and ImageMagick are available to the renderer. Stop the three foreground processes before starting the units.

~~~bash
mkdir -p "$HOME/.config/systemd/user"
for role in board tutor web; do
  case "$role" in
    board) args='-m board.service --port 8010' ;;
    tutor) args='-m academy.tutor_server --port 8011' ;;
    web) args='serve.py --port 8784' ;;
  esac
  cat > "$HOME/.config/systemd/user/tives-$role.service" <<EOF
[Unit]
Description=TIVES Academy $role
[Service]
WorkingDirectory=%h/src/TIVES-Academy
EnvironmentFile=%h/.config/tives-academy/host.env
Environment="PATH=$PATH"
ExecStart="%h/src/TIVES-Academy/.venv-tives/bin/python" $args
Restart=on-failure
RestartSec=3
[Install]
WantedBy=default.target
EOF
done
systemctl --user daemon-reload
systemctl --user enable --now tives-board tives-tutor tives-web
~~~

## 4. Verify a model-backed lesson and a voiced recording

~~~bash
curl -fsS http://127.0.0.1:8010/health | jq .
curl -fsS http://127.0.0.1:8011/health | jq .
curl -fsS http://127.0.0.1:8784/api/academy/status | jq .
curl -fsS --max-time 45 -H 'Origin: http://127.0.0.1:8784' \
  -H 'Content-Type: application/json' \
  -d '{"lesson":"ai-2-2","segment":"s1","question":"What does the vertical gap between a dot and the fitted line mean?"}' \
  http://127.0.0.1:8784/api/academy/ask | jq '{source,answer,cite}'

curl -fsS --max-time 30 -H 'Origin: http://127.0.0.1:8784' \
  -H 'Content-Type: application/json' \
  -d '{"text":"Fahim is ready to teach on Linux.","language":"en"}' \
  http://127.0.0.1:8784/api/academy/voice -o /tmp/tives-classroom.wav
ffprobe -v error -show_entries format=format_name,duration \
  -of default=nw=1 /tmp/tives-classroom.wav
~~~

Look for four **Ready** statuses. A Qwen answer reports **"source":"model"** with a lesson citation. **transcript** means a fallback answered. Check the exact model ID, upstream structured JSON support and latency if that persists. The teaching client allows seven seconds per upstream request. **socratic** is an intentional hint during an active check. The voice endpoint caches successful WAVs, so use step 2 to test Kokoro directly.

- [Fitting a line](http://127.0.0.1:8784/academy.html?lesson=ai-2-2) plays the narrated lesson and supports **Raise hand**.
- [The virtual lab](http://127.0.0.1:8784/) opens the floor directly. Free chat on the standalone floor uses its built-in coach and optional Gemini. Qwen backs the classroom's teaching answers.
- [Local authoring](http://127.0.0.1:8784/author.html) lets you edit and preview lesson drafts.

To bake an English recording, run this from the checkout with the settings loaded. The media endpoint should return a recording manifest containing the video, poster and audio URLs.

  ~~~bash
cd "$HOME/src/TIVES-Academy"
. .venv-tives/bin/activate
set -a
. "$HOME/.config/tives-academy/host.env"
set +a
python tools/bake.py ai-1-1 --width 640 --height 360 --fps 6
curl -fsS http://127.0.0.1:8784/api/academy/media/ai-1-1 |
  jq '.segments[0] | {video,audio,poster}'
~~~

Omit the size and fps options for the standard 1600 × 900 recording at 30 fps. Use **--captions-only** when synthesizing speech is unavailable. For Arabic recordings, supply a compatible Arabic WAV service with **TIVES_ARABIC_TTS_URL** and **TIVES_ARABIC_TTS_VOICE**. Keep approved lesson revisions under **dist/published** and their matching recordings under **dist/baked** when migrating. Git omits both directories.

## 5. Install and verify Najm

The workspace includes the C# **Tives.Board** adapter. It keeps the existing port **8010** render API and sends left-to-right lesson frames to Najm. Build Najm and the adapter on Ubuntu, then point the board service at the published DLL. Right-to-left recordings continue through the SVG renderer for Arabic shaping. [Najm pinned source](https://github.com/XMinty77/Najm/tree/fb1b4f0a3fa633263b93fdbdea085c2a17cc05bc)

### 5.1 Install the pinned .NET SDK

Najm's global.json selects **10.0.111** and accepts later patches in the **10.0.1xx** feature band. Install that exact SDK in a separate directory if your active .NET is in a different feature band. The user-local install needs the native .NET runtime dependencies for your distribution. On Debian or Ubuntu, install the distro's ICU, OpenSSL, Kerberos and zlib packages using the Microsoft dependency list, plus the libraries below. [Linux .NET dependencies](https://learn.microsoft.com/en-us/dotnet/core/install/linux) · [.NET installer options](https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-install-script)

~~~bash
sudo apt-get install -y ca-certificates curl git ffmpeg fontconfig \
  libfontconfig1 libegl1 libegl-mesa0 libgl1 libgl1-mesa-dri

install -d "$HOME/.local/share/tives-najm-sdk"
curl -fsSL https://dot.net/v1/dotnet-install.sh \
  -o "$HOME/.local/share/tives-najm-sdk/dotnet-install.sh"
bash "$HOME/.local/share/tives-najm-sdk/dotnet-install.sh" \
  --version 10.0.111 --install-dir "$HOME/.local/share/tives-najm-sdk"
export DOTNET_ROOT="$HOME/.local/share/tives-najm-sdk"
export PATH="$DOTNET_ROOT:$PATH"
dotnet --list-sdks
~~~

Repeat those two export lines when opening a new shell dedicated to Najm. If your machine already has a compatible SDK, use it and skip the user-local install.

### 5.2 Use your Najm checkout and build the pinned adapter

Use your existing checkout at **`$HOME/Najm`** (for this account, `/home/student-tives03/Najm`). Linux paths are case-sensitive. The full commit below matches the pin in the platform plan. Locked restore uses the NuGet package versions checked into Najm. [Najm at the pinned commit](https://github.com/XMinty77/Najm/tree/fb1b4f0a3fa633263b93fdbdea085c2a17cc05bc)

~~~bash
NAJM_DIR="$HOME/Najm"
test -d "$NAJM_DIR/.git"
git -C "$NAJM_DIR" status --short
git -C "$NAJM_DIR" fetch origin
git -C "$NAJM_DIR" checkout --detach fb1b4f0a3fa633263b93fdbdea085c2a17cc05bc
cd "$NAJM_DIR"
git rev-parse HEAD
dotnet --version
dotnet restore --locked-mode Najm.slnx
dotnet build Najm.slnx -c Release --no-restore

cd "$HOME/src/TIVES-Academy"
dotnet publish board/Tives.Board/Tives.Board.csproj -c Release \
  -p:NajmRoot="$NAJM_DIR" -o "$PWD/dist/tives-najm"
env_file="$HOME/.config/tives-academy/host.env"
dotnet_path="$(command -v dotnet)"
sed -i -E '/^TIVES_(DOTNET|BOARD_NAJM_DLL)=/d' "$env_file"
cat >> "$env_file" <<EOF
TIVES_DOTNET=$dotnet_path
TIVES_BOARD_NAJM_DLL=$HOME/src/TIVES-Academy/dist/tives-najm/Tives.Board.dll
EOF
chmod 600 "$env_file"
systemctl --user restart tives-board
curl -fsS http://127.0.0.1:8010/health | jq -e '.engine == "tives-najm-1"'
~~~

If restore fails to reach NuGet, check HTTPS access to **api.nuget.org**. If the headless renderer cannot initialize, check the Mesa packages installed above and retry with **LIBGL_ALWAYS_SOFTWARE=1** in the board service environment.

### 5.3 Render a PNG and an MP4

The Orrery sample exercises the Skia path independently of the Academy. Render the PNG first to isolate basic rendering from FFmpeg. The video renders the full sample animation, which can take a few minutes.

~~~bash
cd "$HOME/Najm"
dotnet run --project samples/Najm.Samples.Orrery -c Release --no-build -- \
  out/tives-najm --stills-only --at 0
file out/tives-najm/orrery-00000ms.png

dotnet run --project samples/Najm.Samples.Orrery -c Release --no-build -- \
  out/tives-najm --video-only
ffprobe -v error -select_streams v:0 \
  -show_entries stream=codec_name,width,height -of default=nw=1 \
  out/tives-najm/orrery.mp4
~~~

Expect a PNG image and **codec_name=h264**. The Academy adapter health check above confirms that the same Najm build now serves lesson bakes on port 8010.

### 5.4 Bake the Rock-inspired Academy course

The course is visible from the Academy home screen after the source sync. Bake the three lessons to add Kokoro narration and Najm video. These render jobs can take several minutes each.

~~~bash
cd "$HOME/src/TIVES-Academy"
. .venv-tives/bin/activate
set -a
. "$HOME/.config/tives-academy/host.env"
set +a
for lesson in rock-farm-problem rock-one-neuron rock-hidden-space; do
  python tools/bake.py "$lesson"
done

curl -fsS http://127.0.0.1:8784/api/academy/media/rock-hidden-space |
  jq -e 'select(.engine == "tives-najm-1") | {engine, first: (.segments[0] | {video,audio})}'
~~~

### 5.5 Teacher imports from Open edX Studio

Open the exact teacher page at **http://127.0.0.1:8784/author.html** on the Mac after the Academy SSH browser forward is running. This is where you test file import to Dify and course generation. Select the Dify collection, enter the course ID/title, then upload one source per chapter item in the exact teaching order. Wait until all rows show **completed**, then choose **Generate animated draft with Fahim**. The saved prompt is `academy/course_prompt.py`; generated chapters and lessons retain the upload order.

Review every generated narration, source and checkpoint in Studio, then check the approval box and choose **Bake with Kokoro and Najm, then publish**. This writes the Academy release and Open edX archive. If you prefer terminal review, use:

~~~bash
cd "$HOME/src/TIVES-Academy"
. .venv-tives/bin/activate
set -a
. "$HOME/.config/tives-academy/host.env"
set +a
python tools/pdf-course.py review COURSE_ID
read -r -p 'Paste the reviewed approval digest: ' approval_digest
python tools/pdf-course.py publish COURSE_ID --run pdf1 --approve "$approval_digest"
systemctl --user restart tives-web tives-tutor
~~~

The published course is then available to the Academy and as an Open edX import archive under `dist/olx-pdf/`. Its exact Open edX key is `course-v1:TIVES+COURSE_ID+pdf1` (replace `COURSE_ID` with the Course ID entered in the teacher page). In Studio, create or select that matching course, then use **Tools → Import** and upload `dist/olx-pdf/COURSE_ID.tar.gz`. This import is the step that links the generated content to the Open edX course; publishing the archive alone does not modify a Studio course. The teacher page displays the exact key and archive path when publishing finishes. Each source is uploaded to Dify using its course/chapter/item label; the service key stays on the Ubuntu host.

The Rock whiteboard also has a persistent **Ask Fahim** input. It includes the current narration cue and chapter in each Qwen request; Fahim’s answer is shown over the whiteboard and spoken by the configured workstation TTS service.

For a second PC running the Rock workbench, use the loopback SSH tunnel and the three-endpoint Rock contract in [ROCK_API.md](ROCK_API.md). The API continues to listen on Ubuntu loopback; Qwen and TTS are not opened directly to the LAN.

To generate another course from indexed Dify PDFs with the same animated-beat method, follow [the reusable authoring prompt](COURSE_GENERATION_PROMPT.md) and the draft/review/publish commands in [the Dify course kit](../tives-pdf-kit/README.md#5-generate-review-bake-and-verify-a-pdf-course).

## 6. Configure the Open edX preview

Install Docker Engine and its Compose v2 and Buildx plugins for your distribution. Run this section as the Linux account that runs the Academy services. The private proxy example uses standard Docker Engine on Linux. [Docker Engine installation](https://docs.docker.com/engine/install/) · [Tutor system requirements](https://docs.tutor.edly.io/gettingstarted/requirements.html)

~~~bash
docker version
docker compose version
docker buildx version
cd "$HOME/src/TIVES-Academy"
. .venv-tives/bin/activate
export TUTOR_ROOT="$HOME/.local/share/tives-openedx"
export TUTOR_PLUGINS_ROOT="$HOME/.config/tives-academy/tutor-plugins"
mkdir -p "$TUTOR_PLUGINS_ROOT"
python -m pip install 'tutor[full]==22.0.4' -e openedx/tutor-plugin-tives
~~~

Use the same **TUTOR_ROOT** and **TUTOR_PLUGINS_ROOT** in future Tutor shells. The Academy stages the XBlock source and assets in Tutor's build context. Tutor 22.0.4 needs the following build hook to install that staged package into the LMS and Studio image.

~~~bash
cat > "$TUTOR_PLUGINS_ROOT/tivesimage.py" <<'PY'
from tutor import hooks

hooks.Filters.ENV_PATCHES.add_item((
    "openedx-dockerfile-post-python-requirements",
    "COPY ./requirements/tives-blocks /mnt/tives-blocks\n"
    "RUN $PIP_COMMAND install --no-deps /mnt/tives-blocks",
))
PY
tutor plugins enable mfe tives tivesimage
set -a
. "$HOME/.config/tives-academy/host.env"
set +a
tutor config save \
  --set LMS_HOST=local.openedx.io --set CMS_HOST=studio.local.openedx.io \
  --set MFE_HOST=apps.local.openedx.io --set ENABLE_HTTPS=false \
  --set CADDY_HTTP_PORT=127.0.0.1:80 \
  --set DOCKER_IMAGE_OPENEDX=tives-openedx:verawood \
  --set TIVES_LLM_MODEL="$TIVES_LLM_MODEL" --set TIVES_TTS_VOICE="$TIVES_TTS_VOICE" \
  --set TIVES_LLM_URL=http://tives-host:8008 --set TIVES_TTS_URL=http://tives-host:8009 \
  --set TIVES_NAJM_URL=http://tives-host:8010 --set TIVES_TUTOR_URL=http://tives-host:8011 \
  --set TIVES_CLASSROOM_URL=http://tives-host:8784 --set TIVES_LAB_ORIGIN=http://127.0.0.1:8784
python tools/stage-openedx.py --tutor-root "$TUTOR_ROOT"
grep -F 'COPY ./requirements/tives-blocks' "$TUTOR_ROOT/env/build/openedx/Dockerfile"
~~~

The preview binds the LMS web proxy to loopback. **TIVES_LAB_ORIGIN** is a browser address. When you later deploy to other learner machines, configure real HTTPS domains and serve the built lab from a learner-reachable HTTPS origin. Keep the local authoring service on loopback.

## 7. Connect Tutor's containers to Linux localhost

Tutor containers have their own loopback addresses. The private relay below lets them reach the existing SSH forwards and TIVES services via host Unix sockets. Docker publishes no model ports.

~~~bash
sudo apt-get install -y socat
relay="$HOME/.config/tives-academy/relay"
install -d -m 700 "$relay" "$HOME/.config/systemd/user"
cat > "$HOME/.config/systemd/user/tives-socket@.service" <<'UNIT'
[Unit]
Description=TIVES private socket for host port %i
[Service]
ExecStart=/usr/bin/socat UNIX-LISTEN:%h/.config/tives-academy/relay/%i.sock,fork,unlink-early,mode=0600 TCP4:127.0.0.1:%i
Restart=on-failure
RestartSec=2
[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload
for port in 8008 8009 8010 8011 8784; do
  systemctl --user enable --now "tives-socket@$port.service"
done
curl -fsS --unix-socket "$relay/8011.sock" http://127.0.0.1:8011/health
~~~

On a machine without a systemd user session, you can run the same five socat commands in a terminal. Replace **%h** with the Linux home directory and **%i** with one port per process. Keep the processes running.

The proxy forwards only the paths that the gateway and LMS use. It sets the loopback Host header expected by the tutor and board services and forwards recording range requests.

~~~bash
cat > "$relay/nginx.conf" <<'NGINX'
worker_processes 1;
pid /tmp/tives-nginx.pid;
error_log /dev/stderr warn;
events { worker_connections 256; }
http {
  access_log /dev/stdout;
  client_body_temp_path /tmp/tives-client;
  proxy_temp_path /tmp/tives-proxy;
  fastcgi_temp_path /tmp/tives-fastcgi;
  uwsgi_temp_path /tmp/tives-uwsgi;
  scgi_temp_path /tmp/tives-scgi;
  client_max_body_size 2m;
  proxy_buffering off;
  proxy_read_timeout 90s;
NGINX
for port in 8008 8009 8010 8011 8784; do
  case "$port" in
    8008) routes='^/v1/(models|chat/completions)$' ;;
    8009) routes='^/(health|tts)$' ;;
    8010) routes='^/health$' ;;
    8011) routes='^/(health|teach|grade/protocol)$' ;;
    8784) routes='^/api/academy/media/' ;;
  esac
  cat >> "$relay/nginx.conf" <<EOF
  upstream host_$port { server unix:/relay/$port.sock; }
  server {
    listen $port;
    location ~ $routes {
      proxy_set_header Host 127.0.0.1:$port;
      proxy_set_header Origin "";
      proxy_pass http://host_$port;
    }
    location / { return 404; }
  }
EOF
done
echo '}' >> "$relay/nginx.conf"
~~~

Add the relay to Tutor. For a fresh Tutor root, the following creates the override. If it exists, merge the service into that file's **services** map. The numeric Docker user matches the Linux account that owns the sockets. Rootless or user-namespace-remapped Docker needs a matching socket-owner mapping. [Tutor Compose overrides](https://docs.tutor.edly.io/local.html#customizing-the-deployed-services)

~~~bash
override="$TUTOR_ROOT/env/local/docker-compose.override.yml"
if test -e "$override"; then
  echo "Merge the tives-host service into the existing $override."
else
  cat > "$override" <<EOF
services:
  tives-host:
    image: nginx:stable-alpine
    restart: unless-stopped
    user: "$(id -u):$(id -g)"
    entrypoint: ["nginx"]
    command: ["-c", "/relay/nginx.conf", "-g", "daemon off;"]
    volumes:
      - "$relay:/relay:ro"
EOF
fi
tutor local dc config --services | grep -x tives-host
tutor local dc run --rm --no-deps tives-host -t -c /relay/nginx.conf
tutor local dc up -d tives-host
~~~

## 8. Launch the LMS and verify the gateway

~~~bash
cd "$HOME/src/TIVES-Academy"
. .venv-tives/bin/activate
export TUTOR_ROOT="$HOME/.local/share/tives-openedx"
export TUTOR_PLUGINS_ROOT="$HOME/.config/tives-academy/tutor-plugins"
mkdir -p "$TUTOR_ROOT/data/tives-gateway"
sudo chown 10001 "$TUTOR_ROOT/data/tives-gateway"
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
docker buildx inspect --bootstrap
tutor plugins enable mfe tives tivesimage
gateway_image="$(tutor config printvalue TIVES_GATEWAY_IMAGE)"
test -n "$gateway_image"
docker build -t "$gateway_image" gateway

# Regenerate Tutor's Dockerfile, stage the current XBlock, then cap webpack's
# visible CPU count. Keep the RUN command on one Dockerfile line.
tutor config save
python tools/stage-openedx.py --tutor-root "$TUTOR_ROOT"
python3 - <<'PY'
import os
from pathlib import Path

dockerfile = Path(os.environ["TUTOR_ROOT"]) / "env/build/openedx/Dockerfile"
text = dockerfile.read_text()
old = "RUN npm run webpack"
new = "RUN printf '%s' 'const os = require(\"node:os\"); const getCpus = os.cpus.bind(os); os.cpus = () => getCpus().slice(0, 2); os.availableParallelism = () => 2;' > /tmp/tives-limit-webpack-cpus.cjs && NODE_OPTIONS=--require=/tmp/tives-limit-webpack-cpus.cjs npm run webpack && rm /tmp/tives-limit-webpack-cpus.cjs"
if text.count(old) != 1:
    raise SystemExit(f"Expected one '{old}' command in {dockerfile}; no edit made.")
dockerfile.write_text(text.replace(old, new, 1))
print("Limited Open edX webpack worker CPU count to 2.")
PY

tutor images build openedx
tutor local launch --non-interactive
tutor local do settheme tives
tutor local status

tutor local exec lms python -c 'from importlib.metadata import entry_points; print(sorted(e.name for e in entry_points(group="xblock.v1") if e.name.startswith("tives-")))'
tutor local exec tives-gateway python -c 'import urllib.request as u; paths=["8008/v1/models","8009/health","8010/health","8011/health"]; [print(p,u.urlopen("http://tives-host:"+p,timeout=8).status) for p in paths]'
~~~

This selects a dedicated BuildKit builder limited to one concurrent build step to avoid exhausting RAM. The Open edX image build may take longer. The setting survives future builds because the named builder and its configuration are stored in your Docker user environment.

BuildKit's limit only serializes image build steps; one Open edX `npm run webpack` process can still exceed physical RAM. If it ends with `Killed`, `ResourceExhausted`, or status 137, inspect `free -h`, `swapon --show`, and `df -h /`. If swap is absent or small and `/` has at least 9 GB free, add an 8 GB persistent swap file before retrying. Swap avoids the kernel killing webpack, though the build can run slowly while swapping. Keep the existing BuildKit parallelism limit enabled.

Expect **tives-board**, **tives-lab** and **tives-protocol** from the LMS, then four HTTP 200 responses from the gateway. Use the staff and learner accounts already in your Tutor database. The learner username in your earlier transcript already exists; do not run `createuser` for it again.

~~~bash
read -r -p 'Staff email: ' staff_email
tutor local do createuser --staff --superuser tivesadmin "$staff_email"
getent hosts local.openedx.io studio.local.openedx.io apps.local.openedx.io
curl -sS -o /dev/null -w '%{http_code}\n' http://local.openedx.io/api/ai/status
~~~

If the names do not resolve to loopback, add **127.0.0.1 local.openedx.io studio.local.openedx.io apps.local.openedx.io** to the browser machine's **/etc/hosts**. An anonymous status request should return **401**. Sign in to the LMS, then verify that Qwen streams a reply and Kokoro plays audio in the authenticated demo. [Open edX LMS](http://local.openedx.io/) · [AI demo](http://local.openedx.io/api/ai/demo)

## 9. Import courses and test a learner session

~~~bash
cd "$HOME/src/TIVES-Academy"
.venv-tives/bin/python tools/json2olx.py --interactive --output dist/olx-classroom
ls -lh dist/olx-classroom/*.tar.gz
~~~

1. Sign in as **tivesadmin**. Create four empty courses with organization **TIVES**, run **draft**, and the course numbers below. [Open edX Studio](http://studio.local.openedx.io/)
2. Open **Tools → Import** and upload the matching archive to each course. Import replaces content in the destination course.
3. If necessary, set course and enrollment dates to include today. Publish the units and enroll **tiveslearner**.
4. As the learner, open **Fitting a line**, play a segment, raise a hand, submit a check and revisit the unit. Check the saved position and grade.
5. Open **Your first walk through the lab** in the materials course. Verify the lab opens, save a run, and check that evidence returns to the classroom. Open the Arabic lesson to check right-to-left layout.

| Course number | Archive under dist/olx-classroom |
| --- | --- |
| intro-to-ai | intro-to-ai.tar.gz |
| synthesis-characterization | synthesis-characterization.tar.gz |
| neural-networks-from-farms | neural-networks-from-farms.tar.gz |
| arabic-intro | arabic-intro.tar.gz |

## Troubleshooting and maintenance

| Symptom | Check |
| --- | --- |
| Both model ports refuse connections | Run **ss -ltnp** and check your SSH terminal. Restore the forward, then rerun step 2. |
| Qwen health works but a lesson falls back to its transcript | Compare the model ID and check structured JSON support, citations and upstream latency using step 4. |
| The LMS gateway shows services unavailable while the host tests work | Run the container probes in step 8. Use **tutor local logs --tail=60 tives-host tives-gateway** and check the relay user and socket ownership. |
| A local API returns 403 | The Academy browser API needs matching URL and Origin. The tutor and board service-to-service endpoints expect a loopback Host header and no browser Origin. |
| The Open edX lab frame stays blank | Open the configured lab origin directly in the learner's browser. For an HTTPS LMS, serve the Lab over HTTPS. |
| The renderer reports missing_tools or fails on SVG | Confirm **magick**, Node and FFmpeg are available to the board process. Run the conversion below. |
| Najm builds but Academy recordings still use SVG | Check `TIVES_BOARD_NAJM_DLL` and `TIVES_DOTNET` in the board service environment, then restart `tives-board` and confirm `/health` reports `tives-najm-1`. Arabic recordings intentionally use the SVG renderer. |

~~~bash
printf '%s' '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="10"/></svg>' |
  magick -font /usr/share/fonts/truetype/dejavu/DejaVuSans.ttf svg:- PNG24:/tmp/tives-board-test.png
file /tmp/tives-board-test.png
~~~

If the ImageMagick build or policy blocks SVG, use a board-only **rsvg-convert** wrapper. System ImageMagick settings can stay in place. Review text and math placement in the first rendered lesson because the rasterizer changes.

~~~bash
sudo apt-get install -y librsvg2-bin
mkdir -p "$HOME/.config/tives-academy/board-bin"
cat > "$HOME/.config/tives-academy/board-bin/magick" <<'SH'
#!/bin/bash
set -eu
if [[ ${1:-} == -font ]]; then shift 2; fi
[[ $# == 2 && $1 == svg:- && $2 == PNG24:* ]] || exit 2
exec /usr/bin/rsvg-convert --format=png --output="${2#PNG24:}"
SH
chmod 700 "$HOME/.config/tives-academy/board-bin/magick"
~~~

For the foreground board process, restart it with the wrapper in PATH. For a systemd-managed board, apply the second block instead.

~~~bash
PATH="$HOME/.config/tives-academy/board-bin:$PATH" python -m board.service --port 8010
~~~

~~~bash
mkdir -p "$HOME/.config/systemd/user/tives-board.service.d"
printf '[Service]\nEnvironment="PATH=%s:%s"\n' "$HOME/.config/tives-academy/board-bin" "$PATH" \
  > "$HOME/.config/systemd/user/tives-board.service.d/svg.conf"
systemctl --user daemon-reload
systemctl --user restart tives-board
~~~

After editing host settings, restart the web, board and tutor services. For Tutor, rerun the relevant configuration command, restage the build context when XBlock assets change, and rebuild the image before relaunching. Back up the Tutor project root, database and approved **dist/published** and **dist/baked** data before upgrades.

Optional retrieval services can be configured through **TIVES_EMBEDDING_URL**, **TIVES_RERANK_URL** and **TIVES_QDRANT_URL** in the host environment. With those settings loaded, run **python tools/index-courses.py** and restart the web and tutor services. Without these endpoints the classroom retrieves local lesson excerpts.

The earlier baseline deployment guide was prepared against Git commit **173f628**. Its recorded frontend and simulated API checks do not cover the current Mac workspace edits or live Ubuntu/workstation services. Sync the current source using section 0, then run the live deployment steps here. [Academy baseline source](https://github.com/saap1tech/TIVES-Academy/tree/173f628bdf945af68eeb5d8b15d2b7bb5fa10ea2) · [Najm source](https://github.com/XMinty77/Najm/tree/fb1b4f0a3fa633263b93fdbdea085c2a17cc05bc)
