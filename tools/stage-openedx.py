"""Copy the built Fahim XBlocks and native theme into Tutor's image context."""
import argparse
from pathlib import Path
from shutil import copytree, ignore_patterns
import subprocess

ROOT=Path(__file__).resolve().parents[1]


def stage(tutor_root):
    build=tutor_root/"env"/"build"/"openedx"
    if not (build/"Dockerfile").is_file():
        raise ValueError("Run tutor config save before staging the Open edX image.")
    source=ROOT/"xblocks"/"tives-blocks"
    public=source/"tives_blocks"/"public"
    if any(not (public/name).is_file() for name in ("block.js","classroom.js","teacher.js","guide.glb")):
        raise ValueError("Run npm run build first.")
    requirements=build/"requirements"
    copytree(source,requirements/source.name,dirs_exist_ok=True,ignore=ignore_patterns("__pycache__","*.egg-info",".DS_Store"))
    copytree(ROOT/"openedx"/"theme"/"tives",build/"themes"/"tives",dirs_exist_ok=True,ignore=ignore_patterns(".DS_Store"))
    private=requirements/"private.txt"
    lines=private.read_text().splitlines() if private.is_file() else []
    if "-e ./tives-blocks" not in lines:
        private.write_text("\n".join([*lines,"-e ./tives-blocks"])+"\n")
    return build


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tutor-root",type=Path,help="Tutor project root, defaults to tutor config printroot.")
    args=parser.parse_args()
    try:
        root=args.tutor_root or Path(subprocess.check_output(["tutor","config","printroot"],text=True).strip())
        print(stage(root))
    except (OSError,ValueError,subprocess.CalledProcessError) as error:
        parser.exit(1,f"Cannot stage Open edX: {error}\n")


if __name__=="__main__":
    main()
