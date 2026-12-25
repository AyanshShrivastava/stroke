"""Image -> 3D shape with local Hunyuan3D-2 (mini-turbo). Run with the WinPortable python:
  <HY3D>\python_standalone\python.exe -s hy3d_shape.py input.png out.glb [--steps 30] [--octree 380] [--seed 1234] [--faces 40000]
Removes the background, generates the mesh, removes floaters/degenerate faces and reduces faces."""
import argparse, os, sys, time
ap = argparse.ArgumentParser()
ap.add_argument("image"); ap.add_argument("out")
ap.add_argument("--steps", type=int, default=30)
ap.add_argument("--octree", type=int, default=380)
ap.add_argument("--guidance", type=float, default=5.0)
ap.add_argument("--seed", type=int, default=1234)
ap.add_argument("--faces", type=int, default=40000)
ap.add_argument("--subfolder", default="hunyuan3d-dit-v2-mini-turbo")
ap.add_argument("--model", default="tencent/Hunyuan3D-2mini")
a = ap.parse_args()
root = os.environ.get("HY3D_ROOT", r"E:\AI\Hunyuan3D2_WinPortable")
os.environ.setdefault("HF_HUB_CACHE", os.path.join(root, "HuggingFaceHub"))
os.environ.setdefault("HY3DGEN_MODELS", os.path.join(root, "HuggingFaceHub"))
sys.path.insert(0, os.path.join(root, "Hunyuan3D-2"))
import torch
from PIL import Image
from hy3dgen.rembg import BackgroundRemover
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline, FloaterRemover, DegenerateFaceRemover, FaceReducer
t = time.time()
print("[1/4] removing background", flush=True)
img = Image.open(a.image).convert("RGB")
img = BackgroundRemover()(img)
img.save(os.path.splitext(a.out)[0] + "_nobg.png")
print("[2/4] loading Hunyuan3D", a.model, a.subfolder, flush=True)
pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(a.model, subfolder=a.subfolder, use_safetensors=True, device="cuda")
try: pipe.enable_flashvdm(mc_algo="mc")
except Exception as e: print("flashvdm off:", e)
print("[3/4] generating shape", flush=True)
mesh = pipe(image=img, num_inference_steps=a.steps, guidance_scale=a.guidance, octree_resolution=a.octree,
            num_chunks=20000, generator=torch.manual_seed(a.seed), output_type="trimesh")[0]
print("[4/4] cleaning mesh", flush=True)
mesh = FloaterRemover()(mesh); mesh = DegenerateFaceRemover()(mesh); mesh = FaceReducer()(mesh, max_facenum=a.faces)
mesh.export(a.out)
print(f"done: {a.out}  faces={len(mesh.faces)}  {time.time()-t:.0f}s", flush=True)
