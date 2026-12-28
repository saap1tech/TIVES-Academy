# Starter Template Knowledge

This reference file demonstrates chapter-scoped knowledge grounding for the Tives Academy AI tutor.

## Content Hierarchy
Tives Academy organizes interactive lessons into five levels:
- **Unit**: A complete course module (defined in `content/unit.json`).
- **Chapter**: A major topic inside the Unit (for example, Introduction to AI, How Does a Machine Learn?, Generative AI, Prompt Engineering).
- **Part**: A self-contained playable interactive lesson inside a Chapter (`content/<chapter>/parts/<partId>.<lang>.json`).
- **Beat**: A modular visual/narrative or interactive segment inside a Part.
- **Cue**: An individual spoken narration line with optional timing and visual direction.
