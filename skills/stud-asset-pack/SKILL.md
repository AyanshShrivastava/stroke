---
name: "stud-asset-pack"
description: "Build Roblox models in the user's Stud Asset Pack style: classic stud-surface props (crates, stalls, lamps, wells) and block trees/nature (cube canopies, snow plates, floating islands), with no clipping."
---

# Stud Asset Pack style

The user owns a "Stud Asset Pack" (kept in the Roblox place "Assets", inside the Workspace folder `Stud asset pack ` with a trailing space). New models should look like they came from that pack. It has two halves, and this skill covers both:

- **Props** (its `Stud Asset Pack.Assets` folder: crates, chests, presents, coin stacks, bench, fence, sign, windmill, fountain, machines). Built from chunky 1-stud beams and boards in warm wood tones plus classic Roblox red, yellow and white.
- **Block trees and nature** (its `Trees` and `Nature` folders). Maroon blocky trunks with root blocks, chamfered lime cube canopies, thin pale-blue snow plates, red-rock floating islands with grass tops.

This is a different look from the user's other two packs (`stud-voxel-trees`: slab-leaf trees with stud textures; `stud-rocks-and-cliffs`). Use this skill when the user asks for things "like the stud asset pack", or shows a screenshot of cube-canopy trees or of the pack's props.

## Workflow

1. `list_roblox_studios`; confirm the place. The pack may have moved: search `game:GetDescendants()` for a model named `Gold Machine` or a folder named `Stud Asset Pack` rather than assuming a path. The user reorganises folders while you work, so re-find things before each step instead of reusing old paths.
2. Before building something new, read 1-3 of the pack's own models that are closest to it (sizes, colours, surfaces, how parts meet) with a dump of Size, relative position, Orientation, Color, Material and TopSurface.
3. Use or create the generators in ServerStorage: `StudPropGen` for props, `StudBlockGen` for trees and nature (sources below). Add a builder function and add its name to `M.ORDER` (props) or `M.ROWS` (block).
4. Build with a fresh require (ModuleScripts are cached). For StudBlockGen, build far away first (e.g. y 500, z 3000), then move the whole pack onto ground by testing candidate spots with `GetPartBoundsInBox` for an empty box 40 studs bigger than the pack. Put new packs inside the user's `Stud asset pack ` folder.
5. Run `M.check(pack)`; it must return 0. Also check nothing else in the place touches the new parts (exclude Baseplate, GreenTerrain, Terrain).
6. Read each model's part count and size; a model that comes out much smaller than designed usually means an axis mix-up (see below).
7. `screen_capture` from above and in front (y 15-35), never inside a model. If a capture is black, the Studio window is minimised; say so.
8. Report what was built, part counts, overlap count, where it is, and that the place is not saved.

## Style rules

| Rule | Why |
|---|---|
| Material Plastic, and every surface set to `Enum.SurfaceType.Studs` | That is how the pack is made (1,486 of its parts); the classic studs are the look |
| Props also get a faint `Texture` 3014551673 at `StudsPerTileU/V = 2`, Transparency 0.75 on every face | Matches the pack's props; the block trees and nature have no texture, only stud surfaces |
| Neon only for small lights (lantern glass, flames, crystals), with Smooth surfaces and no texture | Matches the pack; big neon washes out |
| Prop palette: wood `(166,96,63)`, light `(193,121,82)`, extra light `(206,129,87)`, dark `(130,67,45)`; red `(196,40,28)`, white `(242,243,243)`, yellow `(245,205,48)` | Sampled from the pack |
| Tree palette: trunk `(143,69,64)`, dark `(107,51,48)`; leaves `(151,212,8)`, `(143,197,8)`, `(124,171,7)`, `(114,157,6)`, `(108,148,6)`; snow `(194,247,255)` | Sampled from the pack's Trees and Nature |
| Props are built from 1-stud beams, 0.3-0.5 thick boards, and simple boxes | The pack's crate, bench and fence are made that way |
| Canopies are cubes with chamfered edges (a plus shape when seen from the side) | The pack builds them from a core cube plus crossed boxes; on a grid this is a box minus the cells near two faces |
| Trunks are 1 or 2 studs wide with 1x1 root blocks of height 1-3 around the base | The pack's trees all have this |
| Snow is thin 0.2-stud plates on top faces plus drips 0.6-1.8 long down the sides | The pack's snowy trees use thin plates, not white blocks |
| Floating islands: 2-layer chamfered grass top over a maroon body that tapers in steps underneath | The pack's Hill models |

## No clipping

The user asked many times that nothing clips. Pack models do overlap internally (crossed canopy boxes), but new models must not:

- Props: place every part by its min corner and size (`blk`) so faces meet exactly. Where one board would cross another (an X brace), put one diagonal in front of the rails and one behind, each fitted corner to corner with `fitBrace`. Posts go beside counters and tops, never through them.
- Block trees: everything is set on a 1-stud grid, then merged into blocks, so parts cannot overlap. Snow plates sit on faces; any drip that touches another part is removed (`cleanSnow`).
- Check with shrunk probes (`M.check`) and against the rest of the place.

## Traps met while building this

- In StudBlockGen, `set(g, i, j, k)` is (x, z, y). Mixing the order made canopies flat and models half height. Check sizes after building.
- A chamfer must ignore an axis too thin to chamfer on both sides (`sx > 2 * bev`), otherwise thin slabs lose whole edges and shrink.
- A first prop placement landed among other packs; find an empty patch with a box test instead of sliding a row a short way.

## StudPropGen source (props)

```lua
-- Stud props in the style of the "Stud Asset Pack": chunky 1-stud beams and boards, classic stud
-- surfaces on every face plus a light stud texture, warm wood tones, classic red / yellow / white.
-- Every part is placed edge to edge so nothing clips; M.check() verifies it.
--   require(game.ServerStorage.StudPropGen).build(origin, parentFolder)
local M = {}
M.STUD = "rbxassetid://3014551673"
M.GAP = 6
local function C(r, g, b) return Color3.fromRGB(r, g, b) end
local WOOD, WOOD_L, WOOD_XL, WOOD_D = C(166, 96, 63), C(193, 121, 82), C(206, 129, 87), C(130, 67, 45)
local RED, WHITE, YELLOW, GOLD = C(196, 40, 28), C(242, 243, 243), C(245, 205, 48), C(226, 170, 40)
local GREY, DGREY, BLACK, BLUE = C(163, 162, 165), C(99, 95, 98), C(27, 42, 53), C(13, 105, 172)
local HAY, HAY_D, GREEN = C(226, 190, 100), C(200, 160, 75), C(75, 151, 75)
local FLAME, FLAME_T, LAMP = C(255, 120, 30), C(255, 220, 80), C(255, 230, 140)

local SURF = {"TopSurface", "BottomSurface", "FrontSurface", "BackSurface", "LeftSurface", "RightSurface"}
local FACES = {Enum.NormalId.Top, Enum.NormalId.Bottom, Enum.NormalId.Front, Enum.NormalId.Back, Enum.NormalId.Left, Enum.NormalId.Right}
-- one block in the pack's style: Plastic, stud surfaces, light stud texture; neon blocks stay plain
local function box(m, size, at, col, neon)
	local p = Instance.new("Part")
	p.Name = neon and "Glow" or "Part"
	p.Anchored = true
	p.Size = size
	p.CFrame = typeof(at) == "CFrame" and at or CFrame.new(at)
	p.Color = col
	if neon then
		p.Material = Enum.Material.Neon
		for _, s in SURF do p[s] = Enum.SurfaceType.Smooth end
	else
		p.Material = Enum.Material.Plastic
		for _, s in SURF do p[s] = Enum.SurfaceType.Studs end
		for _, f in FACES do
			local t = Instance.new("Texture")
			t.Name = "Studs"
			t.Texture = M.STUD
			t.Face = f
			t.StudsPerTileU, t.StudsPerTileV = 2, 2
			t.Transparency = 0.75
			t.Parent = p
		end
	end
	p.Parent = m
	return p
end
-- a block given by its min corner and size (makes edge-to-edge placement easy to read)
local function blk(m, x0, y0, z0, sx, sy, sz, col, neon)
	return box(m, Vector3.new(sx, sy, sz), Vector3.new(x0 + sx / 2, y0 + sy / 2, z0 + sz / 2), col, neon)
end
-- plank of width w laid corner to corner in a W x H box: tilt and length
local function fitBrace(W, H, w)
	local lo, hi = 0, math.pi / 2
	for _ = 1, 40 do
		local th = (lo + hi) / 2
		local L = (W - w * math.sin(th)) / math.cos(th)
		if L * math.sin(th) + w * math.cos(th) > H then hi = th else lo = th end
	end
	local th = (lo + hi) / 2
	return th, (W - w * math.sin(th)) / math.cos(th)
end

M.PROPS = {}
local P = M.PROPS

function P.HayBale(m)
	local x = -2.1
	for i, w in {1.0, 0.3, 1.4, 0.3, 1.0} do
		local strap = i % 2 == 0
		if strap then blk(m, x, 0, -1.6, w, 2.7, 3.2, WOOD_D) else blk(m, x, 0, -1.5, w, 2.5, 3, HAY) end
		x += w
	end
end

function P.Barrel(m)
	local y = 0
	for i, s in {{3.2, 0.4, WOOD_D}, {3, 1.4, WOOD}, {3.2, 0.4, WOOD_D}, {3, 1.4, WOOD}, {3.2, 0.4, WOOD_D}} do
		blk(m, -s[1] / 2, y, -s[1] / 2, s[1], s[2], s[1], s[3])
		y += s[2]
	end
	blk(m, -1.2, y, -1.2, 2.4, 0.2, 2.4, WOOD_L)
end

function P.WaterTrough(m)
	blk(m, -3, 0, -1.2, 6, 0.6, 2.4, WOOD)
	blk(m, -3, 0.6, 0.8, 6, 1.2, 0.4, WOOD_L)
	blk(m, -3, 0.6, -1.2, 6, 1.2, 0.4, WOOD_L)
	blk(m, -3, 0.6, -0.8, 0.4, 1.2, 1.6, WOOD_D)
	blk(m, 2.6, 0.6, -0.8, 0.4, 1.2, 1.6, WOOD_D)
	blk(m, -2.6, 0.6, -0.8, 5.2, 0.8, 1.6, BLUE)
end

function P.Cart(m)
	for _, x in {-1.2, 1.2} do
		for _, z in {-1.9, 1.5} do blk(m, x - 0.8, 0, z, 1.6, 1.6, 0.4, BLACK) end
	end
	blk(m, -2, 1, -1.5, 4, 0.4, 3, WOOD)
	blk(m, -2, 1.4, 1.2, 4, 1, 0.3, WOOD_L)
	blk(m, -2, 1.4, -1.5, 4, 1, 0.3, WOOD_L)
	blk(m, -2, 1.4, -1.2, 0.3, 1, 2.4, WOOD_D)
	blk(m, 1.7, 1.4, -1.2, 0.3, 1, 2.4, WOOD_D)
	blk(m, -1.7, 1.4, -1.2, 3.4, 0.6, 2.4, HAY)
	blk(m, 2, 1.6, 0.7, 2.4, 0.3, 0.3, WOOD_D)
	blk(m, 2, 1.6, -1, 2.4, 0.3, 0.3, WOOD_D)
end

function P.Gate(m)
	blk(m, -3.5, 0, -0.5, 1, 5, 1, WOOD_D)
	blk(m, 2.5, 0, -0.5, 1, 5, 1, WOOD_D)
	blk(m, -3.5, 5, -0.6, 1, 0.4, 1.2, WOOD_L)
	blk(m, 2.5, 5, -0.6, 1, 0.4, 1.2, WOOD_L)
	blk(m, -2.5, 0.8, -0.2, 5, 0.7, 0.4, WOOD)
	blk(m, -2.5, 3.5, -0.2, 5, 0.7, 0.4, WOOD)
	-- X brace: one diagonal in front of the rails, one behind, each fitted corner to corner
	local th, L = fitBrace(5, 3.4, 0.6)
	local centre = CFrame.new(0, 0.8 + 3.4 / 2, 0)
	box(m, Vector3.new(L, 0.6, 0.3), centre * CFrame.new(0, 0, 0.35) * CFrame.Angles(0, 0, th), WOOD_XL)
	box(m, Vector3.new(L, 0.6, 0.3), centre * CFrame.new(0, 0, -0.35) * CFrame.Angles(0, 0, -th), WOOD_XL)
end

function P.Ladder(m)
	blk(m, -1.2, 0, -0.2, 0.4, 8, 0.4, WOOD_D)
	blk(m, 0.8, 0, -0.2, 0.4, 8, 0.4, WOOD_D)
	for y = 0.8, 7.2, 1.1 do blk(m, -0.8, y, -0.15, 1.6, 0.3, 0.3, WOOD_L) end
end

function P.LampPost(m)
	blk(m, -0.8, 0, -0.8, 1.6, 0.6, 1.6, DGREY)
	blk(m, -0.3, 0.6, -0.3, 0.6, 7, 0.6, BLACK)
	blk(m, -0.8, 7.6, -0.8, 1.6, 0.3, 1.6, BLACK)
	blk(m, -0.5, 7.9, -0.5, 1, 1.4, 1, LAMP, true)
	for _, x in {-0.8, 0.5} do for _, z in {-0.8, 0.5} do blk(m, x, 7.9, z, 0.3, 1.4, 0.3, BLACK) end end
	blk(m, -0.9, 9.3, -0.9, 1.8, 0.3, 1.8, BLACK)
	blk(m, -0.3, 9.6, -0.3, 0.6, 0.4, 0.6, BLACK)
	local light = Instance.new("PointLight"); light.Range = 14; light.Brightness = 1.5; light.Color = LAMP
	light.Parent = m:FindFirstChild("Glow")
end

function P.Mailbox(m)
	blk(m, -0.3, 0, -0.3, 0.6, 3, 0.6, WOOD_D)
	blk(m, -0.6, 3, -1, 1.2, 1.2, 2, RED)
	blk(m, -0.5, 3.2, 1, 1, 0.8, 0.2, WOOD_L)
	blk(m, 0.6, 3.6, -0.5, 0.2, 1.1, 0.2, DGREY)
	blk(m, 0.6, 4.2, -0.3, 0.2, 0.5, 0.7, YELLOW)
end

function P.MarketStall(m)
	blk(m, -3, 0, 0.5, 6, 2.5, 2, WOOD_L)
	blk(m, -3.2, 2.5, 0.3, 6.4, 0.3, 2.4, WOOD_XL)
	for i, col in {GREEN, RED, YELLOW, GREEN, RED} do blk(m, -2.6 + (i - 1) * 1.1, 2.8, 1.1, 0.7, 0.7, 0.7, col) end
	for _, x in {-3, 2.4} do
		blk(m, x, 0, 2.7, 0.6, 6, 0.6, WOOD_D)            -- front posts (clear of the counter top)
		blk(m, x, 0, -2.0, 0.6, 7.2, 0.6, WOOD_D)         -- back posts (taller, the awning slopes up)
	end
	local z, y = 3.4, 6
	for i = 1, 5 do
		blk(m, -3.3, y, z - 1.1, 6.6, 0.3, 1.1, i % 2 == 1 and RED or WHITE)
		z -= 1.1
		y += 0.3
	end
end

function P.Signpost(m)
	blk(m, -0.35, 0, -0.35, 0.7, 6, 0.7, WOOD_D)
	blk(m, -0.45, 6, -0.45, 0.9, 0.3, 0.9, WOOD_L)
	blk(m, 0.35, 4.4, -0.2, 3.2, 0.9, 0.4, WOOD_L)
	blk(m, 3.55, 4.55, -0.2, 0.5, 0.6, 0.4, WOOD_L)
	blk(m, 4.05, 4.7, -0.2, 0.4, 0.3, 0.4, WOOD_L)
	blk(m, -3.55, 3.1, -0.2, 3.2, 0.9, 0.4, WOOD_XL)
	blk(m, -4.05, 3.25, -0.2, 0.5, 0.6, 0.4, WOOD_XL)
	blk(m, -4.45, 3.4, -0.2, 0.4, 0.3, 0.4, WOOD_XL)
end

function P.TrashBin(m)
	blk(m, -1, 0, -1, 2, 2.6, 2, GREY)
	blk(m, -1.15, 2.6, -1.15, 2.3, 0.4, 2.3, DGREY)
	blk(m, -0.4, 3, -0.15, 0.8, 0.3, 0.3, BLACK)
end

function P.Bridge(m)
	for i = 0, 7 do blk(m, -4 + i, 0, -2, 1, 0.4, 4, i % 2 == 0 and WOOD or WOOD_L) end
	for _, z in {-2, 1.5} do
		for _, x in {-4, -0.25, 3.5} do blk(m, x, 0.4, z, 0.5, 2, 0.5, WOOD_D) end
		blk(m, -3.5, 1.9, z + 0.05, 3.25, 0.4, 0.4, WOOD_XL)
		blk(m, 0.25, 1.9, z + 0.05, 3.25, 0.4, 0.4, WOOD_XL)
	end
end

function P.LuckyBlock(m)
	blk(m, -2, 0, -2, 4, 4, 4, YELLOW)
	local pattern = {" ### ", "#   #", "    #", "   # ", "  #  ", "     ", "  #  "}
	for _, face in {1, -1} do
		for row, line in pattern do
			for col = 1, 5 do
				if line:sub(col, col) == "#" then
					local x = (col - 3) * 0.5 * face - 0.25
					local y = 2 + (4 - row) * 0.5 - 0.25
					blk(m, x, y, face == 1 and 2 or -2.2, 0.5, 0.5, 0.2, WHITE)
				end
			end
		end
	end
end

function P.Campfire(m)
	for _, o in {{1.8, 0}, {-1.8, 0}, {0, 1.8}, {0, -1.8}, {1.3, 1.3}, {-1.3, 1.3}, {1.3, -1.3}, {-1.3, -1.3}} do
		blk(m, o[1] - 0.5, 0, o[2] - 0.5, 1, 0.8, 1, (o[1] * o[2] == 0) and GREY or DGREY)
	end
	blk(m, -1.2, 0, -0.3, 2.4, 0.6, 0.6, WOOD_D)
	blk(m, -0.3, 0.6, -1.2, 0.6, 0.6, 2.4, WOOD)
	blk(m, -0.5, 1.2, -0.5, 1, 1, 1, FLAME, true)
	blk(m, -0.25, 2.2, -0.25, 0.5, 0.6, 0.5, FLAME_T, true)
	local light = Instance.new("PointLight"); light.Range = 12; light.Brightness = 2; light.Color = FLAME
	light.Parent = m:FindFirstChild("Glow")
end

function P.Torch(m)
	blk(m, -0.25, 0, -0.25, 0.5, 3, 0.5, WOOD_D)
	blk(m, -0.45, 3, -0.45, 0.9, 0.4, 0.9, DGREY)
	blk(m, -0.3, 3.4, -0.3, 0.6, 0.7, 0.6, FLAME, true)
	blk(m, -0.15, 4.1, -0.15, 0.3, 0.4, 0.3, FLAME_T, true)
	local light = Instance.new("PointLight"); light.Range = 10; light.Brightness = 1.5; light.Color = FLAME
	light.Parent = m:FindFirstChild("Glow")
end

function P.Well(m)
	blk(m, -2.5, 0, 1.7, 5, 2.5, 0.8, GREY)
	blk(m, -2.5, 0, -2.5, 5, 2.5, 0.8, GREY)
	blk(m, -2.5, 0, -1.7, 0.8, 2.5, 3.4, DGREY)
	blk(m, 1.7, 0, -1.7, 0.8, 2.5, 3.4, DGREY)
	blk(m, -1.7, 0, -1.7, 3.4, 1.5, 3.4, BLUE)
	blk(m, -2.4, 2.5, -0.3, 0.6, 5, 0.6, WOOD_D)
	blk(m, 1.8, 2.5, -0.3, 0.6, 5, 0.6, WOOD_D)
	blk(m, -1.8, 6.6, -0.2, 3.6, 0.4, 0.4, WOOD)
	blk(m, -0.075, 5.4, -0.075, 0.15, 1.2, 0.15, HAY_D)
	blk(m, -0.4, 4.6, -0.4, 0.8, 0.8, 0.8, DGREY)
	local y = 7.5
	for _, d in {2, 1.4, 0.8} do
		blk(m, -3, y, -d / 2, 6, 0.4, d, RED)
		y += 0.4
	end
end

M.ORDER = {"HayBale", "Barrel", "WaterTrough", "Cart", "Gate", "Ladder", "LampPost", "Mailbox", "MarketStall",
	"Signpost", "TrashBin", "Bridge", "LuckyBlock", "Campfire", "Torch", "Well"}

function M.make(name)
	local m = Instance.new("Model")
	m.Name = name
	P[name](m)
	return m
end

function M.check(folder)
	local params = OverlapParams.new()
	params.FilterType = Enum.RaycastFilterType.Include
	params.FilterDescendantsInstances = {folder}
	local bad, seen = {}, {}
	for _, p in folder:GetDescendants() do
		if p:IsA("BasePart") then
			local probe = Instance.new("Part")
			probe.Anchored, probe.CanCollide, probe.Transparency = true, false, 1
			probe.Size = (p.Size - Vector3.one * 0.08):Max(Vector3.one * 0.02)
			probe.CFrame = p.CFrame
			probe.Parent = workspace
			for _, h in workspace:GetPartsInPart(probe, params) do
				if h ~= p then
					local label = p.Parent.Name .. ": " .. tostring(p.Size) .. " x " .. tostring(h.Size)
					if not seen[label] then seen[label] = true; table.insert(bad, label) end
				end
			end
			probe:Destroy()
		end
	end
	return bad
end

-- lay the props out in one row from origin; the row slides out in +Z until nothing else touches it
function M.build(origin, parent)
	parent = parent or workspace
	local old = parent:FindFirstChild("StudPropPack")
	if old then old:Destroy() end
	local pack = Instance.new("Folder")
	pack.Name = "StudPropPack"
	pack.Parent = parent
	local x = origin.X
	for _, name in M.ORDER do
		local m = M.make(name)
		m.Parent = pack
		local cf, size = m:GetBoundingBox()
		local lo = cf.Position - size / 2
		local off = Vector3.new(x - lo.X, origin.Y - lo.Y, origin.Z - lo.Z)
		for _, p in m:GetChildren() do if p:IsA("BasePart") then p.CFrame += off end end
		x += size.X + M.GAP
	end
	local op = OverlapParams.new()
	op.FilterType = Enum.RaycastFilterType.Exclude
	local ground = {pack, workspace.Terrain}
	for _, g in {"Baseplate", "GreenTerrain"} do if workspace:FindFirstChild(g) then table.insert(ground, workspace[g]) end end
	op.FilterDescendantsInstances = ground
	local shifts = 0
	while shifts < 80 do
		local touching = false
		for _, p in pack:GetDescendants() do
			if p:IsA("BasePart") and #workspace:GetPartBoundsInBox(p.CFrame, p.Size - Vector3.one * 0.05, op) > 0 then touching = true; break end
		end
		if not touching then break end
		for _, p in pack:GetDescendants() do if p:IsA("BasePart") then p.CFrame += Vector3.new(0, 0, 8) end end
		shifts += 1
	end
	return pack, shifts * 8
end

return M
```

## StudBlockGen source (block trees and nature)

```lua
-- Block trees and nature in the style of the user's "Stud asset pack" Trees/Nature folders:
-- classic Studs surfaces on plain Plastic, maroon trunks with root blocks, chamfered lime cube
-- canopies, thin snow plates draped on top with drips, red-rock floating islands with grass tops.
-- Built on a 1-stud grid and merged into blocks, so nothing overlaps; snow plates sit on faces.
--   require(game.ServerStorage.StudBlockGen).build(origin, parent)
local M = {}
M.GAP = 6
local function C(r, g, b) return Color3.fromRGB(r, g, b) end
local TRUNK, TRUNK_D = C(143, 69, 64), C(107, 51, 48)
local LEAF = {C(151, 212, 8), C(143, 197, 8), C(124, 171, 7), C(114, 157, 6), C(108, 148, 6)}
local SNOW = C(194, 247, 255)
local STONE, STONE_D = C(163, 162, 165), C(130, 128, 134)
M.COL = {trunk = TRUNK, leaf = LEAF, snow = SNOW}

local function key(i, j, k) return i .. "," .. j .. "," .. k end
local function newGrid() return {cells = {}} end
-- NOTE the order: i = x, j = z, k = y
local function set(g, i, j, k, col, tag) if k >= 0 then g.cells[key(i, j, k)] = {i = i, j = j, k = k, c = col, leaf = tag == "leaf"} end end
local function has(g, i, j, k) return g.cells[key(i, j, k)] ~= nil end

-- solid box of cells, min corner (x0, y0, z0)
local function box(g, x0, y0, z0, sx, sy, sz, col, tag)
	for i = x0, x0 + sx - 1 do for j = z0, z0 + sz - 1 do for k = y0, y0 + sy - 1 do set(g, i, j, k, col, tag) end end end
end
-- chamfered box: cells near two faces at once are left out, giving the reference's rounded plus shape
local function rbox(g, x0, y0, z0, sx, sy, sz, bev, col, tag)
	for i = 0, sx - 1 do for j = 0, sz - 1 do for k = 0, sy - 1 do
		local n = 0
		-- an axis too thin for a chamfer on both sides doesn't count (thin slabs only lose their corners)
		if sx > 2 * bev and (i < bev or i >= sx - bev) then n += 1 end
		if sz > 2 * bev and (j < bev or j >= sz - bev) then n += 1 end
		if sy > 2 * bev and (k < bev or k >= sy - bev) then n += 1 end
		if n < 2 then set(g, x0 + i, z0 + j, y0 + k, col, tag) end
	end end end
end
-- a canopy of size s centred over (cx, cz) in stud coordinates, bottom at y
local function canopy(g, cx, cz, y, s, h, bev, col)
	rbox(g, math.floor(cx - s / 2 + 0.5), y, math.floor(cz - s / 2 + 0.5), s, h, s, bev, col, "leaf")
end
-- trunk of width w (cells 0..w-1) and height h, with root blocks around the base
local function trunk(g, rng, w, h, col, roots)
	box(g, 0, 0, 0, w, h, w, col)
	if roots == false then return end
	for _, d in {{-1, 0}, {w, 0}, {0, -1}, {0, w}, {-1, w - 1}, {w, w - 1}, {w - 1, -1}, {w - 1, w}} do
		if rng:NextNumber() < 0.75 then box(g, d[1], 0, d[2], 1, rng:NextInteger(1, 3), 1, col) end
	end
	for _, d in {{-2, 0}, {w + 1, w - 1}, {0, w + 1}, {w - 1, -2}} do
		if rng:NextNumber() < 0.5 then box(g, d[1], 0, d[2], 1, 1, 1, col) end
	end
end
-- stepped arm from the trunk out to (ox, oz) cells at height y, then up to y + up
local function arm(g, ox, oz, y, up, col)
	local i, j = 0, 0
	while i ~= ox do i += (ox > 0 and 1 or -1); set(g, i, j, y, col) end
	while j ~= oz do j += (oz > 0 and 1 or -1); set(g, i, j, y, col) end
	for k = y + 1, y + up do set(g, i, j, k, col) end
end

local B = {}
-- o = {w, h, trunk, leaves, bands, canopies = {{y, s, hh, bev, ox, oz, drop, col}}}
local function cubeTree(g, rng, o)
	local w = o.w or 1
	trunk(g, rng, w, o.h, o.trunk or TRUNK)
	local c = w / 2
	for n, cp in o.canopies do
		local col = cp.col or (o.leaves or LEAF)[((n + (o.shift or 0)) % #(o.leaves or LEAF)) + 1]
		if cp.ox or cp.oz then arm(g, cp.ox or 0, cp.oz or 0, cp.y - 1 - (cp.drop or 0), cp.drop or 0, o.trunk or TRUNK) end
		canopy(g, c + (cp.ox or 0), c + (cp.oz or 0), cp.y, cp.s, cp.hh or cp.s, cp.bev or 1, col)
	end
	if o.bands then
		for _, cell in g.cells do
			if not cell.leaf and cell.i >= 0 and cell.i < w and cell.j >= 0 and cell.j < w and cell.k % 3 == 1 then cell.c = C(40, 40, 50) end
		end
	end
end
B.CubeTree = function(g, rng) cubeTree(g, rng, {h = 7, canopies = {{y = 6, s = 7, hh = 6}}}) end
B.TallCubeTree = function(g, rng) cubeTree(g, rng, {h = 12, canopies = {{y = 6, s = 5, hh = 4}, {y = 11, s = 3, hh = 3}}}) end
B.BigCubeTree = function(g, rng) cubeTree(g, rng, {w = 2, h = 9, canopies = {{y = 8, s = 10, hh = 8, bev = 2}}}) end
B.TwinTree = function(g, rng) cubeTree(g, rng, {w = 2, h = 8, canopies = {{y = 8, s = 8, hh = 7, bev = 2, ox = -4}, {y = 6, s = 6, hh = 6, ox = 4}}}) end
B.TripleTree = function(g, rng) cubeTree(g, rng, {w = 2, h = 10, canopies = {{y = 9, s = 7, hh = 6, ox = -5}, {y = 7, s = 6, hh = 5, oz = 5}, {y = 11, s = 7, hh = 6, ox = 4, oz = -2}}}) end
B.BushyTree = function(g, rng) cubeTree(g, rng, {h = 3, canopies = {{y = 3, s = 7, hh = 5}}}) end
B.AutumnCubeTree = function(g, rng) cubeTree(g, rng, {h = 8, leaves = {C(255, 150, 30), C(235, 100, 20)}, canopies = {{y = 7, s = 7, hh = 6}, {y = 5, s = 5, hh = 4, ox = 4}}}) end
B.RedCubeTree = function(g, rng) cubeTree(g, rng, {w = 2, h = 9, leaves = {C(215, 50, 40), C(190, 35, 35)}, canopies = {{y = 8, s = 9, hh = 7, bev = 2}}}) end
B.CherryCubeTree = function(g, rng) cubeTree(g, rng, {h = 8, trunk = C(110, 55, 60), leaves = {C(255, 150, 200), C(255, 185, 220)}, canopies = {{y = 7, s = 7, hh = 6}, {y = 5, s = 5, hh = 4, ox = -4}, {y = 6, s = 5, hh = 4, oz = 4}}}) end
B.BirchCubeTree = function(g, rng) cubeTree(g, rng, {h = 11, trunk = C(240, 240, 240), bands = true, leaves = {C(190, 225, 40), C(165, 205, 30)}, canopies = {{y = 9, s = 5, hh = 5}, {y = 6, s = 3, hh = 3, ox = 3}}}) end

local function pine(g, rng, tiers, h, leaves)
	trunk(g, rng, 1, h, TRUNK)
	local y = 2
	for n, t in tiers do
		canopy(g, 0.5, 0.5, y, t, 2, 1, (leaves or LEAF)[(n % #(leaves or LEAF)) + 1])
		y += 3 -- one stud of trunk shows between tiers
	end
	set(g, 0, 0, y - 1, (leaves or LEAF)[1], "leaf")
end
B.PineStack = function(g, rng) pine(g, rng, {7, 5, 3}, 9) end
B.TallPineStack = function(g, rng) pine(g, rng, {9, 7, 5, 3}, 12) end
B.DarkPineStack = function(g, rng) pine(g, rng, {7, 5, 5, 3}, 12, {C(40, 125, 60), C(32, 108, 52)}) end

local function palm(g, rng, bendEvery, segs, fronds)
	-- 2x2 trunk segments stacked, later ones shifted 1 stud along +x
	local x, y = 0, 0
	for sgi = 1, segs do
		box(g, x, y, 0, 2, 2, 2, sgi % 2 == 0 and TRUNK_D or TRUNK)
		y += 2
		if sgi % bendEvery == 0 then x += 1 end
	end
	box(g, x - 1, y, -1, 4, 1, 4, LEAF[2], "leaf")       -- crown
	local top = y + 1
	-- fronds: boards stepping out and down from the crown in each direction
	for f, d in fronds do
		local col = LEAF[(f % 2) + 1]
		local px, pz = (d[1] > 0 and x + 3 or (d[1] < 0 and x - 1 or x)), (d[2] > 0 and 3 or (d[2] < 0 and -1 or 0))
		local k = top - 1
		for s = 0, 4 do
			for wdt = 0, 1 do
				local i = px + d[1] * s + (d[1] == 0 and wdt or 0)
				local j = pz + d[2] * s + (d[2] == 0 and wdt or 0)
				set(g, i, j, k, col, "leaf")
			end
			if s >= 1 then k -= 1 end
		end
	end
end
B.PalmTree = function(g, rng) palm(g, rng, 2, 6, {{1, 0}, {-1, 0}, {0, 1}, {0, -1}}) end
B.BentPalm = function(g, rng) palm(g, rng, 1, 7, {{1, 0}, {-1, 0}, {0, 1}, {0, -1}, {1, 1}, {-1, -1}}) end

-- snowy versions: the same tree, with snow plates added after building
local SNOWY = {}
for _, n in {"CubeTree", "TallCubeTree", "TwinTree", "BigCubeTree", "PineStack", "TallPineStack", "PalmTree", "BushyTree"} do
	SNOWY["Snowy" .. n] = B[n]
	B["Snowy" .. n] = B[n]
end
M.SNOWY = SNOWY

local function island(g, rng, s, depth, cap, rock, rockD)
	-- grass top (2 layers, chamfered) with a red-rock body tapering in steps underneath
	local y = depth
	rbox(g, 0, y, 0, s, 2, s, 2, cap, "leaf")
	local w = s - 2
	local k = y - 1
	local layer = 0
	while w >= 2 and k >= 0 do
		local off = math.floor((s - w) / 2)
		rbox(g, off, k, off, w, 1, w, 1, (layer < 2) and rock or rockD)
		k -= 1
		layer += 1
		if layer % 2 == 0 then w -= 2 end
	end
end
B.FloatingIsland = function(g, rng) island(g, rng, 12, 8, LEAF[1], TRUNK, TRUNK_D) end
B.BigFloatingIsland = function(g, rng) island(g, rng, 18, 12, LEAF[2], TRUNK, TRUNK_D) end
B.SnowyIsland = function(g, rng) island(g, rng, 12, 8, LEAF[3], TRUNK, TRUNK_D) end
B.Hill = function(g, rng)
	rbox(g, 2, 0, 2, 10, 7, 10, 2, TRUNK)
	rbox(g, 0, 7, 0, 14, 2, 14, 3, LEAF[1], "leaf")
end
B.Bush = function(g, rng) rbox(g, 0, 0, 0, 4, 3, 4, 1, LEAF[2], "leaf") end
B.BushCluster = function(g, rng)
	rbox(g, 0, 0, 0, 5, 4, 5, 1, LEAF[1], "leaf")
	rbox(g, 5, 0, 1, 4, 3, 4, 1, LEAF[3], "leaf")
	rbox(g, 1, 0, 5, 3, 2, 3, 1, LEAF[2], "leaf")
end
B.CubeRock = function(g, rng)
	rbox(g, 0, 0, 0, 6, 4, 5, 1, STONE)
	rbox(g, 4, 0, 4, 3, 2, 3, 1, STONE_D)
end
B.MossyCubeRock = function(g, rng)
	rbox(g, 0, 0, 0, 6, 4, 6, 1, STONE)
	for _, c in g.cells do if c.k == 3 and rng:NextNumber() < 0.7 then c.c = LEAF[1]; c.leaf = true end end
end
B.Log = function(g, rng)
	rbox(g, 0, 0, 0, 7, 3, 3, 1, TRUNK)
	box(g, -1, 0, 1, 1, 2, 1, C(210, 160, 110))     -- cut end
	box(g, 3, 3, 1, 1, 1, 1, LEAF[1], "leaf")         -- a sprout
end
B.Stump = function(g, rng)
	trunk(g, rng, 2, 2, TRUNK)
	box(g, 0, 2, 0, 2, 1, 2, C(210, 160, 110))
end
local function flower(g, petal)
	box(g, 1, 0, 1, 1, 2, 1, LEAF[3], "leaf")
	box(g, 0, 1, 1, 1, 1, 1, LEAF[1], "leaf")
	for _, d in {{0, 1}, {2, 1}, {1, 0}, {1, 2}} do box(g, d[1], 2, d[2], 1, 1, 1, petal) end
	box(g, 1, 2, 1, 1, 1, 1, C(255, 220, 40))
end
B.RedFlower = function(g) flower(g, C(220, 40, 50)) end
B.BlueFlower = function(g) flower(g, C(60, 120, 230)) end
B.WhiteFlower = function(g) flower(g, C(245, 245, 245)) end
B.CubeMushroom = function(g)
	box(g, 1, 0, 1, 1, 2, 1, C(240, 235, 220))
	rbox(g, 0, 2, 0, 3, 2, 3, 1, C(215, 45, 45))
end

M.BUILDERS = B
M.ROWS = {
	{"BlockTrees", {"CubeTree", "TallCubeTree", "BigCubeTree", "TwinTree", "TripleTree", "BushyTree", "AutumnCubeTree", "RedCubeTree",
		"CherryCubeTree", "BirchCubeTree", "PineStack", "TallPineStack", "DarkPineStack", "PalmTree", "BentPalm"}},
	{"SnowyBlockTrees", {"SnowyCubeTree", "SnowyTallCubeTree", "SnowyTwinTree", "SnowyBigCubeTree", "SnowyPineStack", "SnowyTallPineStack", "SnowyPalmTree", "SnowyBushyTree"}},
	{"BlockNature", {"FloatingIsland", "BigFloatingIsland", "SnowyIsland", "Hill", "Bush", "BushCluster", "CubeRock", "MossyCubeRock",
		"Log", "Stump", "RedFlower", "BlueFlower", "WhiteFlower", "CubeMushroom"}},
}

local SURF = {"TopSurface", "BottomSurface", "FrontSurface", "BackSurface", "LeftSurface", "RightSurface"}
local function part(model, size, centre, col, name)
	local p = Instance.new("Part")
	p.Name = name or "Part"
	p.Anchored = true
	p.Material = Enum.Material.Plastic
	p.Size = size
	p.Position = centre
	p.Color = col
	for _, s in SURF do p[s] = Enum.SurfaceType.Studs end
	p.Parent = model
	return p
end
-- greedy-merge rectangles in one layer: list of {i, j, c}; calls emitRect(i0, i1, j0, j1, c)
local function rects2D(list, emitRect)
	local map, used = {}, {}
	local i0, i1, j0, j1 = math.huge, -math.huge, math.huge, -math.huge
	for _, c in list do
		map[c.i .. "," .. c.j] = c.c
		i0 = math.min(i0, c.i); i1 = math.max(i1, c.i); j0 = math.min(j0, c.j); j1 = math.max(j1, c.j)
	end
	for j = j0, j1 do
		for i = i0, i1 do
			local col = map[i .. "," .. j]
			if col and not used[i .. "," .. j] then
				local ie = i
				while map[(ie + 1) .. "," .. j] == col and not used[(ie + 1) .. "," .. j] do ie += 1 end
				local je = j
				while true do
					local ok = true
					for ii = i, ie do
						local kk = ii .. "," .. (je + 1)
						if map[kk] ~= col or used[kk] then ok = false; break end
					end
					if not ok then break end
					je += 1
				end
				for ii = i, ie do for jj = j, je do used[ii .. "," .. jj] = true end end
				emitRect(i, ie, j, je, col)
			end
		end
	end
end
-- merge layers into rectangles, stack identical rectangles into taller blocks, build the parts
local function emit(g, name)
	local model = Instance.new("Model")
	model.Name = name
	local layers = {}
	for _, c in g.cells do
		layers[c.k] = layers[c.k] or {}
		table.insert(layers[c.k], c)
	end
	local rects = {}
	for k, list in layers do
		rects2D(list, function(i, ie, j, je, col) table.insert(rects, {i = i, ie = ie, j = j, je = je, k0 = k, k1 = k, c = col}) end)
	end
	local byKey = {}
	for _, r in rects do
		local kk = r.i .. "," .. r.ie .. "," .. r.j .. "," .. r.je .. "," .. tostring(r.c)
		byKey[kk] = byKey[kk] or {}
		table.insert(byKey[kk], r)
	end
	for _, list in byKey do
		table.sort(list, function(p, q) return p.k0 < q.k0 end)
		local cur
		local blocks = {}
		for _, r in list do
			if cur and r.k0 == cur.k1 + 1 then cur.k1 = r.k0 else cur = r; table.insert(blocks, cur) end
		end
		for _, r in blocks do
			local h = r.k1 - r.k0 + 1
			part(model, Vector3.new(r.ie - r.i + 1, h, r.je - r.j + 1), Vector3.new((r.i + r.ie + 1) / 2, r.k0 + h / 2, (r.j + r.je + 1) / 2), r.c)
		end
	end
	return model
end

-- thin snow plates on the tops of leaf blocks, plus drips down the sides
local function snowify(g, rng, model)
	local tops = {}
	for _, c in g.cells do
		if c.leaf and not has(g, c.i, c.j, c.k + 1) then
			tops[c.k] = tops[c.k] or {}
			table.insert(tops[c.k], {i = c.i, j = c.j, c = SNOW})
		end
	end
	for k, list in tops do
		rects2D(list, function(i, ie, j, je)
			part(model, Vector3.new(ie - i + 1, 0.2, je - j + 1), Vector3.new((i + ie + 1) / 2, k + 1.1, (j + je + 1) / 2), SNOW, "Snow")
		end)
	end
	for kk, list in tops do
		for _, t in list do
			for _, d in {{1, 0}, {-1, 0}, {0, 1}, {0, -1}} do
				if not has(g, t.i + d[1], t.j + d[2], kk) and rng:NextNumber() < 0.3 then
					local long = has(g, t.i, t.j, kk - 1) and not has(g, t.i + d[1], t.j + d[2], kk - 1) and rng:NextNumber() < 0.5
					local len = long and rng:NextNumber(1.2, 1.8) or rng:NextNumber(0.6, 1)
					local top = kk + 1.2
					local cy = top - len / 2
					local size, pos
					if d[1] ~= 0 then
						size = Vector3.new(0.2, len, 1)
						pos = Vector3.new(d[1] > 0 and t.i + 1.1 or t.i - 0.1, cy, t.j + 0.5)
					else
						size = Vector3.new(1, len, 0.2)
						pos = Vector3.new(t.i + 0.5, cy, d[2] > 0 and t.j + 1.1 or t.j - 0.1)
					end
					part(model, size, pos, SNOW, "SnowDrip")
				end
			end
		end
	end
end

-- remove any snow drip that would clip into anything else in its model
local function cleanSnow(model)
	local params = OverlapParams.new()
	params.FilterType = Enum.RaycastFilterType.Include
	params.FilterDescendantsInstances = {model}
	for _, p in model:GetChildren() do
		if p.Name == "SnowDrip" and p.Parent then
			for _, h in workspace:GetPartBoundsInBox(p.CFrame, p.Size - Vector3.one * 0.04, params) do
				if h ~= p then p:Destroy(); break end
			end
		end
	end
end

function M.make(name, seed)
	local g = newGrid()
	local rng = Random.new(seed or (#name * 113 + string.byte(name, 1) * 3 + string.byte(name, -1)))
	B[name](g, rng)
	local model = emit(g, name)
	if SNOWY[name] or name == "SnowyIsland" then
		snowify(g, rng, model)
		model:SetAttribute("NeedsSnowClean", true)
	end
	return model
end

function M.check(folder)
	local params = OverlapParams.new()
	params.FilterType = Enum.RaycastFilterType.Include
	params.FilterDescendantsInstances = {folder}
	local bad, seen = {}, {}
	for _, p in folder:GetDescendants() do
		if p:IsA("BasePart") then
			for _, h in workspace:GetPartBoundsInBox(p.CFrame, (p.Size - Vector3.one * 0.06):Max(Vector3.one * 0.02), params) do
				if h ~= p then
					local label = p.Parent.Name .. ": " .. p.Name .. " x " .. h.Name
					if not seen[label] then seen[label] = true; table.insert(bad, label) end
				end
			end
		end
	end
	return bad
end

-- lays the rows out from origin. Build far away, then move the whole pack onto clear ground.
function M.build(origin, parent)
	parent = parent or workspace
	local old = parent:FindFirstChild("StudBlockPack")
	if old then old:Destroy() end
	local pack = Instance.new("Folder")
	pack.Name = "StudBlockPack"
	pack.Parent = parent
	local z = origin.Z
	for _, row in M.ROWS do
		local folder = Instance.new("Folder")
		folder.Name = row[1]
		folder.Parent = pack
		local x, depth = origin.X, 0
		for _, name in row[2] do
			local m = M.make(name)
			m.Parent = folder
			if m:GetAttribute("NeedsSnowClean") then cleanSnow(m); m:SetAttribute("NeedsSnowClean", nil) end
			local cf, size = m:GetBoundingBox()
			local lo = cf.Position - size / 2
			local off = Vector3.new(x - lo.X, origin.Y - lo.Y, z - lo.Z)
			for _, p in m:GetChildren() do p.CFrame += off end
			x += size.X + M.GAP
			depth = math.max(depth, size.Z)
		end
		z += depth + M.GAP
		task.wait()
	end
	return pack
end

return M
```

## Moving a built pack onto clear ground

```lua
local minV, maxV = Vector3.one * math.huge, -Vector3.one * math.huge
for _, p in pack:GetDescendants() do if p:IsA("BasePart") then minV = minV:Min(p.Position - p.Size / 2); maxV = maxV:Max(p.Position + p.Size / 2) end end
local size = maxV - minV
local op = OverlapParams.new(); op.FilterType = Enum.RaycastFilterType.Exclude
op.FilterDescendantsInstances = {pack, workspace.Terrain, workspace:FindFirstChild("Baseplate"), workspace:FindFirstChild("GreenTerrain")}
for _, c in {Vector3.new(-600, 0, 150), Vector3.new(-800, 0, 150), Vector3.new(-600, 0, -100)} do
	local centre = c + size / 2
	if #workspace:GetPartBoundsInBox(CFrame.new(centre.X, size.Y / 2 + 1, centre.Z), size + Vector3.new(40, 0, 40), op) == 0 then
		local off = Vector3.new(c.X - minV.X, groundY - minV.Y, c.Z - minV.Z)
		for _, p in pack:GetDescendants() do if p:IsA("BasePart") then p.CFrame += off end end
		break
	end
end
```

## Ideas that fit

- Props matching the pack's reward items: chests, presents, coin and gem stacks, crates (read the pack's own models first and copy their proportions).
- Pen and farm extras: feeding bowl, dragon house, fence pieces, hay piles.
- More block trees: willow (hanging canopy slabs), mushroom trees, crystal trees with small neon tips.
- Snowy variants of any block tree: add its name to the SNOWY list.