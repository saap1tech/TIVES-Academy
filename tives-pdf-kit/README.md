# TIVES Academy from course PDFs

This update adds a PDF-backed teaching and publishing path to the Academy. Dify reads and indexes course PDFs, Qdrant stores their embeddings, and the Academy uses Dify's retrieval API. Qwen writes narration and validated whiteboard actions while the author drafts a course, and reads the current PDF knowledge base again when a learner raises a hand. Kokoro voices the reviewed draft and Najm renders the recording. Open edX keeps enrollments and course delivery.

DeepTutor is an open-source instructor-facing workspace for trying questions and choosing lesson topics. The Academy's existing tutor serves learners and uses the Dify dataset directly. You can publish a new course from PDFs without authoring BoardScript by hand. The recorded lesson uses the exact approved revision. Live questions use the latest indexed PDFs in its dataset.

| Machine | Runs here |
|---|---|
| Workstation at 192.168.158.46 | Existing Qwen and Kokoro, Dify on loopback 8180, its private Qdrant, Ollama embeddings on loopback 11435, optional DeepTutor |
| Linux at 10.42.0.251 | TIVES Academy, its PDF authoring and tutor commands, Najm, and Open edX |
| Mac | SSH client and optional Dify browser |

Your pasted Tutor command printed both Open edX passwords. Rotate them on Linux with the interactive password prompts below before sharing the preview. Keep the Dify key in its local file.

~~~bash
cd "$HOME/src/TIVES-Academy"
source .venv-tives/bin/activate
export TUTOR_ROOT="$HOME/.local/share/tives-openedx"
export TUTOR_PLUGINS_ROOT="$HOME/.config/tives-academy/tutor-plugins"
tutor local exec lms ./manage.py lms changepassword tivesadmin
tutor local exec lms ./manage.py lms changepassword tiveslearner
~~~

## 1. Copy this Mac workspace to Ubuntu

Use the SSH route you provided. This copies the current Academy source and setup kit while leaving Ubuntu's `.git`, `.env`, Python environment, dependencies, and generated `dist` releases in place. Run this on the Mac, then open the Ubuntu shell.

~~~bash
ssh student-tives03@10.42.0.251 'command -v rsync >/dev/null 2>&1 || { sudo apt-get update && sudo apt-get install -y rsync; }; mkdir -p "$HOME/src/TIVES-Academy"'
rsync -av \
  --exclude='.git/' --exclude='node_modules/' --exclude='.venv-tives/' \
  --exclude='dist/' --exclude='__pycache__/' --exclude='.env' --exclude='.DS_Store' \
  /Users/developer/development/Fahim/ \
  student-tives03@10.42.0.251:src/TIVES-Academy/
ssh student-tives03@10.42.0.251
~~~

On Ubuntu, copy the Dify setup script to the workstation and log in there:

~~~bash
scp "$HOME/src/TIVES-Academy/tives-pdf-kit/setup-dify-workstation.sh" \
  tivesuser@192.168.158.46:
ssh tivesuser@192.168.158.46
~~~

## 2. Run on the workstation

The setup uses Docker Engine, Docker Compose 2.35 or later, Git, Python 3, curl and openssl. Use the workstation account that is authorized to run Docker. [Dify Compose deployment](https://docs.dify.ai/en/self-host/deploy/quick-start/docker-compose) · [Docker Engine installation](https://docs.docker.com/engine/install/)

~~~bash
hostname
docker info >/dev/null
docker compose version
bash ~/setup-dify-workstation.sh
~~~

It uses Dify 1.20.0's bundled PostgreSQL and Qdrant, adds a CPU Ollama service with BGE-M3, and generates credentials on first setup. The Ollama image is pulled from its upstream rolling tag. Dify and the host-side Ollama port are published to loopback. Leave the existing Qwen and Kokoro services on **8008** and **8009**. [Qdrant deployment basics](https://qdrant.tech/documentation/quickstart/) · [BGE-M3 embedding model](https://ollama.com/library/bge-m3)

Check the stack any time on the workstation:

~~~bash
cd ~/dify-tives/docker
docker compose -p tives_rag -f docker-compose.yaml -f compose.tives.yaml ps
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8180/install
~~~

### Optional DeepTutor workspace

With Python 3.11+ and Node.js installed on the workstation, create a separate environment. The following starts the full web app so a teacher can upload the same PDFs and test questions before selecting the Academy's topics. [DeepTutor installation and runtime options](https://github.com/HKUDS/DeepTutor/#-get-started)

~~~bash
mkdir -p ~/tives-deeptutor
cd ~/tives-deeptutor
python3 -m venv .venv
source .venv/bin/activate
python -m pip install 'deeptutor[full]'
deeptutor init
deeptutor start
~~~

Use the printed local address, normally port 3782. In DeepTutor's provider settings use your existing OpenAI-compatible chat service **http://127.0.0.1:8008/v1**, model **Qwen3-8B-AWQ**, and the Ollama embedding provider at **http://127.0.0.1:11435**, model **bge-m3**. In its Knowledge Center create a collection and upload the same PDFs. Ask it for a short list of lesson objectives and use those as topics in step 4. Changing DeepTutor's own collection does not update Dify's. Upload approved course PDFs to Dify for the learners' knowledge base.

If you want this UI on Linux, add `-L 127.0.0.1:3782:127.0.0.1:3782` to the Ubuntu-to-workstation forward and the Mac-to-Ubuntu forward.

## 3. Forward the workstation services

After Dify is running, open one persistent Ubuntu terminal for Qwen, Kokoro, and Dify. Leave it open while using the Academy.

~~~bash
ssh -NT -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
  -L 127.0.0.1:8008:127.0.0.1:8008 \
  -L 127.0.0.1:8009:127.0.0.1:8009 \
  -L 127.0.0.1:8180:127.0.0.1:8180 \
  tivesuser@192.168.158.46
~~~

In a separate Mac terminal, forward the Ubuntu Academy and Dify ports so you can use their screens from the Mac:

~~~bash
ssh -NT -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
  -L 127.0.0.1:8180:127.0.0.1:8180 \
  -L 127.0.0.1:8784:127.0.0.1:8784 \
  student-tives03@10.42.0.251
~~~

Open **http://127.0.0.1:8180/install** on the Mac to configure Dify and **http://127.0.0.1:8784/** to use the Academy.

1. Create the Dify administrator in the browser. Under **Settings → Model Provider**, install the **Ollama** provider. Add a **Text Embedding** model named **bge-m3** with Base URL **http://ollama:11434**. Dify reaches the container by name. [Dify's Ollama provider](https://marketplace.dify.ai/plugin/langgenius/ollama)
2. Create a knowledge base named **TIVES Regression**. Upload the two PDFs from **sample-pdfs** or upload your own course PDFs. Use a knowledge base per course or release. For scanned documents, add an OCR text layer first. Start with the sample PDFs, which already contain searchable text.
3. Choose **High Quality** with **bge-m3**, select **General** chunking and wait for indexing to finish. In the retrieval test, search for **mean squared error** and check that Dify returns a relevant passage.
4. Open the knowledge base's API access settings. Copy its dataset UUID and create a **Knowledge Base API** key. The Academy calls this API from Python. Use the prompts in step 4 to enter the values privately. [Dify API overview](https://docs.dify.ai/en/api-reference/guides/get-started)

Dify handles retrieval in this integration. Qwen generates the Academy's teaching responses through the existing Linux port 8008, so PDF search does not require a second Qwen deployment or a Dify LLM plugin.

## 4. Apply the Academy changes on Linux

The Mac-to-Ubuntu sync already includes the Dify integration source. Do not apply `tives-pdf-rag.patch` on top of this synchronized checkout; the patch is only for a separate clean checkout at revision **173f628**. Run this block on Ubuntu after setting up Dify and the forwards. It stores the Dify key outside shell history and sets a 45-second budget for PDF teaching.

~~~bash
(
  set -euo pipefail
  cd "$HOME/src/TIVES-Academy"
  source .venv-tives/bin/activate
  install -d -m 700 ~/.config/tives-academy
  read -r -p 'Dify knowledge base dataset UUID: ' dataset
  [[ $dataset =~ ^[[:xdigit:]]{8}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{12}$ ]]
  read -rs -p 'Dify knowledge base API key: ' dataset_token
  echo
  test -n "$dataset_token"
  umask 077
  printf '%s\n' "$dataset_token" > ~/.config/tives-academy/dify.key
  unset dataset_token
  env_file="$HOME/.config/tives-academy/host.env"
  touch "$env_file"
  sed -i -E '/^TIVES_(DIFY_URL|DIFY_DATASETS|DIFY_KEY_FILE|PDF_LLM_TIMEOUT)=/d' "$env_file"
  cat >> "$env_file" <<EOF
TIVES_DIFY_URL=http://127.0.0.1:8180/v1
TIVES_DIFY_DATASETS=$dataset
TIVES_DIFY_KEY_FILE=$HOME/.config/tives-academy/dify.key
TIVES_PDF_LLM_TIMEOUT=45
EOF
  chmod 600 "$env_file" "$HOME/.config/tives-academy/dify.key"
  umask 022
  npm run build
  systemctl --user restart tives-web tives-tutor
)
~~~

Before generating a course, check both the model and the document pipeline. The probe prints PDF names and the first part of the retrieved texts. If legitimate documents from several subjects are indexed, start with a smaller subject-specific dataset.

~~~bash
cd "$HOME/src/TIVES-Academy"
source .venv-tives/bin/activate
set -a
source ~/.config/tives-academy/host.env
set +a

jq -n --arg model "$TIVES_LLM_MODEL" \
  '{model:$model,messages:[{role:"user",content:"Explain residuals in one sentence."}],max_tokens:96,chat_template_kwargs:{enable_thinking:false}}' |
  curl --noproxy '*' -fsS --max-time 60 http://127.0.0.1:8008/v1/chat/completions \
  -H 'Content-Type: application/json' --data-binary @- |
  jq -er '.choices[0].message.content | select(length > 0)'

python tools/pdf-course.py probe --dataset "$TIVES_DIFY_DATASETS" \
  --query 'How is mean squared error calculated from residuals?'

curl --noproxy '*' -fsS http://127.0.0.1:8010/health | jq -e '.engine == "tives-najm-1"'
curl --noproxy '*' -fsS http://127.0.0.1:8009/health | jq -e '.status == "ready"'
~~~

If Qwen still times out at 45 seconds for PDF questions and draft generation, first check how long the direct request takes, and that the workstation is not saturated. You can raise **TIVES_PDF_LLM_TIMEOUT** to 60 in **host.env**, reload that file, and restart **tives-web** and **tives-tutor**. The separate **TIVES_LLM_TIMEOUT** setting from the earlier patch applies to the existing authored lessons.

## 5. Generate, review, bake, and verify a PDF course

### Teacher workflow from the Academy / Open edX Studio

Open **Studio** in Open edX and choose **Open TIVES course materials and AI authoring**, or use `http://127.0.0.1:8784/author.html` through the existing SSH port forward. Add one document at a time in teaching order, assigning each file a chapter and item title. The teacher page uploads files to the configured Dify collection and saves an ordered manifest under `dist/pdf-imports/`. After every upload reports **completed**, choose **Generate animated draft with Fahim**. That uses the saved prompt in `academy/course_prompt.py` and creates a Dify-grounded course outline with narrated beats, whiteboard actions and conceptual questions.

Review every narration, source and answer key in the teacher page, then check the approval box and choose **Bake with Kokoro and Najm, then publish**. The workflow creates the Academy release and Open edX archive. Import that archive into the matching Open edX course in Studio.

These sample topics match the bundled PDFs. Each topic becomes a lesson with three generated teaching segments. You can supply other topics for PDFs you indexed. Drafts are generated from the sources, with citations and only the board actions that pass the Academy's validator.

~~~bash
python tools/pdf-course.py draft \
  --dataset "$TIVES_DIFY_DATASETS" \
  --course regression-pdfs \
  --title 'Regression from course PDFs' \
  --topic 'Predictions and residuals' \
  --topic 'Mean squared error'

python tools/pdf-course.py review regression-pdfs
~~~

Read the narration and citations printed by **review**. If you edit a lesson under **dist/pdf-drafts/regression-pdfs/lessons/**, run **review** again to get the digest for that revision. Publish the reviewed draft using the digest shown by the command. The command generates Kokoro WAVs, requires the Najm engine and exports an interactive Open edX archive.

~~~bash
read -r -p 'Paste the reviewed approval digest: ' approval_digest
python tools/pdf-course.py publish regression-pdfs --run pdf1 --approve "$approval_digest" &&
  systemctl --user restart tives-web tives-tutor
~~~

Verify the media manifest reports Najm and includes narration. The Academy API returns **pdf-rag** for answers sourced through Dify. Set a long enough client timeout for retrieval plus model inference.

~~~bash
curl --noproxy '*' -fsS http://127.0.0.1:8784/api/academy/media/pdf-regression-pdfs-1 |
  jq -e 'select(.engine == "tives-najm-1") | {engine, first: (.segments[0] | {video,audio})}'

curl --noproxy '*' -fsS --max-time 75 http://127.0.0.1:8784/api/academy/ask \
  -H 'Origin: http://127.0.0.1:8784' -H 'Content-Type: application/json' \
  -d '{"lesson":"pdf-regression-pdfs-1","segment":"s1","question":"What is a residual if the observed value is 9 and the prediction is 7?"}' |
  jq -e 'select(.source == "pdf-rag") | {source,answer,cite}'
~~~

Open [the first PDF lesson](http://127.0.0.1:8784/academy.html?lesson=pdf-regression-pdfs-1) on Linux. Play the narration, open **Transcript** to see the recording sources, then click **Raise hand** and verify a PDF citation. Dify chunk numbers are references to indexed excerpts. Page numbers depend on the document's extraction metadata.

## 6. Deliver the course in your existing Open edX

Open edX requires the rebuilt XBlock assets for displaying PDF citations. The following updates the gateway's wait if it still has the original 12-second limit, then stages, rebuilds and recreates the affected services. Your existing Tutor databases remain in the same deployment root.

~~~bash
cd "$HOME/src/TIVES-Academy"
source .venv-tives/bin/activate
export TUTOR_ROOT="$HOME/.local/share/tives-openedx"
export TUTOR_PLUGINS_ROOT="$HOME/.config/tives-academy/tutor-plugins"

python - <<'PY'
from pathlib import Path

path = Path("gateway/app.py")
src = path.read_text()
orig = "timeout=httpx.Timeout(12, connect=3)"
new = "timeout=httpx.Timeout(80, connect=3)"
if orig in src:
    src = src.replace(orig, new, 1)
elif new not in src:
    raise SystemExit("Check the /api/tutor/teach timeout in gateway/app.py before rebuilding.")
old_reply = '"answer":answer,"segment":segment,\n'
new_reply = '"answer":answer,"segment":segment,"source":data.get("source"),\n'
path.write_text(src.replace(old_reply, new_reply, 1))
PY

python tools/stage-openedx.py --tutor-root "$TUTOR_ROOT" &&
  tutor images build openedx &&
  docker build -t "$(tutor config printvalue TIVES_GATEWAY_IMAGE)" gateway &&
  tutor local dc up -d --no-deps --force-recreate lms cms lms-worker cms-worker tives-gateway

ls -lh dist/olx-pdf/regression-pdfs.tar.gz
~~~

In [Studio](http://studio.local.openedx.io/), create an empty course with organization **TIVES**, number **regression-pdfs**, and run **pdf1**. In that course choose **Tools → Import** and upload **dist/olx-pdf/regression-pdfs.tar.gz**. Publish the units, enroll the test learner, and repeat the narrated-playback and **Raise hand** checks in the LMS. If using a Mac browser for Studio, transfer the archive to the Mac after creating it.

If the hosted lesson can play recorded media but questions fail, test whether Open edX can reach the Linux tutor through the existing relay:

~~~bash
tutor local exec tives-gateway python -c \
  'import urllib.request as u; print(u.urlopen("http://tives-host:8011/health",timeout=5).read().decode())'
journalctl --user -u tives-tutor -n 30 --no-pager
~~~

The separate Dify API stays on the host SSH forward. The authenticated gateway reaches the Linux tutor, which calls Dify itself. There is no new Dify or Qdrant port on the public Open edX proxy.

## Update the curriculum

Replace or add PDFs in Dify, wait for indexing, and run the retrieval probe again. Live questions see the updated index. To create updated recordings from that material, draft and review a new revision under a new course ID, bake it, then import into a new Open edX course. Keep separate Dify datasets per released curriculum if you want both recorded and live teaching to stay tied to the same source edition.

Keep **dist/pdf-drafts**, **dist/pdf-courses**, **dist/baked** and **dist/olx-pdf** with the deployment's backups. These are generated data, and the Academy's Git checkout ignores **dist**.

The implementation was tested in a local workspace using simulated Dify, Qwen and bake responses plus the real Open edX archive exporter. The workstation Compose files were checked against Dify 1.20.0 source. Run the live checks above on your machines to verify Docker, PDF indexing, Qwen, Kokoro, Najm and the signed-in LMS.
