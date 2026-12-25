---
tags: [luau, viewportframe, vfx, ui, portals, cracks, 3d-in-ui, type/technique, area/vfx, level/intermediate]
source: "github.com/sebasvcx/ViewportStencil v1.0.1 and github.com/TheNexusAvenger/Module3D, reviewed 2026-12-08"
---
# ViewportFrame Tricks - ViewportStencil and Module3D

<!-- tldr:start -->
> [!tldr] TL;DR
> - **ViewportStencil:** fake holes, cracks, craters and portals *inside* a wall or floor without cutting geometry. A SurfaceGui ViewportFrame uses an off-axis projection that follows the player camera, plus a mask plane whose vertex alpha is erased so only the opening shows.
> - **Module3D:** show a 3D model inside a 2D frame (shop cards, inventory slots, BillboardGuis) with one call: `Module3D:Attach3D(frame, model)`.
> - Both are bundled as source in library/collections/luau-modules/.
>
> Cost: TL;DR ~140 tok · whole note ~0.6k tok.
<!-- tldr:end -->

## ViewportStencil in practice

```lua
local ViewportStencil = require(game.ReplicatedStorage.ViewportStencil)
local cf = ViewportStencil.Utils.fromMouse(nil, nil, math.random() * 2 * math.pi)
if cf then ViewportStencil.new(crack:Clone(), cf, { lifetime = 10 }) end
```

- Client only (LocalScript). Always pass a clone: the stencil owns and destroys the model.
- The CFrame's UpVector is the surface normal; `Utils` builds it from a raycast, so floors, walls and slopes all work.
- Cost is GPU rendering of each visible ViewportFrame: keep few stencils on screen and simple meshes. Off-screen or far stencils are disabled automatically.
- Limits: no anti-aliasing on ViewportFrames, rectangular surface (the mask makes the shape), overlapping stencils don't merge.
- Built on EgoMoose's rbx-viewport-window (off-axis projection) and the DevForum "ViewportFrame masking" trick.

## Module3D in practice

```lua
local Model3D = Module3D:Attach3D(frame, towerModel)
Model3D:SetDepthMultiplier(1.2)
Model3D.CurrentCamera.FieldOfView = 5
Model3D.Visible = true
-- spin: Model3D:SetCFrame(CFrame.Angles(0, t, 0) * CFrame.Angles(math.rad(-10), 0, 0))
```

A low FieldOfView flattens perspective for clean item icons. Good for pet/tower shops and inventory previews.

## License

Both MIT (© 2026 Aziorux / Sebas_Devv; © 2020 TheNexusAvenger).
