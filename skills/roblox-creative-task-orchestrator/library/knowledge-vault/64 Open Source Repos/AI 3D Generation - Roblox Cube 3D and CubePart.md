---
tags: [ai-3d, text-to-3d, roblox-cube, cubepart, generation, type/tool, area/ai, level/advanced]
source: "github.com/Roblox/cube, reviewed 2026-12-08"
---
# AI 3D Generation - Roblox Cube 3D and CubePart

<!-- tldr:start -->
> [!tldr] TL;DR
> - Roblox's open models for 3D: **Cube 3D** (text → shape, v0.5 adds richer compositions and **bounding-box conditioning**) and **CubePart** (May 2026: mesh + parts schema → one mesh per part, ready to animate or script).
> - Try it without installing: Hugging Face demo (huggingface.co/spaces/Roblox/cube3d-interactive) or the Colab linked in the repo.
> - Local: `pip install -e .[meshlab]`, download weights from huggingface.co/Roblox/cube3d-v0.5, then `python -m cube3d.generate --gpt-ckpt-path … --shape-ckpt-path … --prompt "A tall pagoda" --bounding-box-xyz 1.0 2.0 1.5` → .obj.
>
> Cost: TL;DR ~170 tok · whole note ~0.4k tok.
<!-- tldr:end -->

Output is untextured geometry: run it through library/skills/roblox-3d-model or blender-creature for cleanup, UVs, materials and Roblox import rules. `--fast-inference` needs enough VRAM and does not work on macOS. Studio's own Assistant/mesh generation uses the same family of models.

## License

CUBE3D research-only RAIL-MS license: research use only, so don't ship generated assets in a commercial game without reading the terms. Not bundled.
