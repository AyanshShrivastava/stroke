--!strict
--[[
	qa_audit.luau — read-only scene audit for Roblox Studio.

	Run it with Studio MCP `execute_luau` (paste the whole file) or in the Command Bar.
	It changes nothing. It prints a report and returns it as a string.

	Checks: parts/meshes (anchoring, collision on decoration, expensive fidelity), particles/beams/trails/
	highlights/lights budgets, sounds without SoundGroup, UI sized by Offset only, legacy script calls,
	and key Workspace/Lighting settings. Thresholds are in CONFIG; tune them per project and device target.
]]

local CONFIG = {
	maxListed = 8, -- worst offenders listed per check
	highParticleRate = 60, -- enabled emitters above this Rate are flagged
	mobileRateCap = 100, -- one emitter makes ~100 particles/s on mobile (field value): higher Rate is wasted there
	brightRoomLights = 12, -- this many enabled lights inside one model usually blows a room out
	longParticleLifetime = 5, -- seconds
	bigParticleSize = 30, -- studs, max of the Size sequence
	highlightLimit = 255, -- client display limit (Creator Hub highlighting guide); disabled ones count
	shadowLightBudget = 8,
	emitterBudget = 120, -- ParticleEmitters in the place (always-on + templates in Workspace)
	root = workspace, -- audit this subtree for 3D checks (set to a Model to audit one build)
}

local Lighting = game:GetService("Lighting")
local SoundService = game:GetService("SoundService")
local StarterGui = game:GetService("StarterGui")

local lines: { string } = {}
local function out(s: string)
	table.insert(lines, s)
end

local function safeGet(inst: Instance, prop: string): any
	local ok, value = pcall(function()
		return (inst :: any)[prop]
	end)
	return if ok then value else nil
end

local function pathOf(inst: Instance): string
	return inst:GetFullName()
end

local function listSome(title: string, items: { Instance }, note: string?)
	out(string.format("  %s: %d%s", title, #items, if note then " — " .. note else ""))
	for i = 1, math.min(#items, CONFIG.maxListed) do
		out("    - " .. pathOf(items[i]))
	end
	if #items > CONFIG.maxListed then
		out(string.format("    … and %d more", #items - CONFIG.maxListed))
	end
end

local function maxOfSequence(seq: any): number
	local m = 0
	if typeof(seq) == "NumberSequence" then
		for _, kp in seq.Keypoints do
			m = math.max(m, kp.Value + kp.Envelope)
		end
	end
	return m
end

-- 1. Settings -------------------------------------------------------------------------------------
out("== Settings")
out("  Workspace.StreamingEnabled = " .. tostring(safeGet(workspace, "StreamingEnabled")))
out("  Workspace.FallenPartsDestroyHeight = " .. tostring(safeGet(workspace, "FallenPartsDestroyHeight")))
out("  Lighting.LightingStyle = " .. tostring(safeGet(Lighting, "LightingStyle")))
out("  Lighting.PrioritizeLightingQuality = " .. tostring(safeGet(Lighting, "PrioritizeLightingQuality")))
out("  Lighting.Technology (legacy) = " .. tostring(safeGet(Lighting, "Technology")))
out("  Lighting has Atmosphere = " .. tostring(Lighting:FindFirstChildOfClass("Atmosphere") ~= nil))

-- 2. Geometry -------------------------------------------------------------------------------------
local parts, meshParts, unions = 0, 0, 0
local unanchored: { Instance } = {}
local preciseCollision: { Instance } = {}
local preciseRender: { Instance } = {}
local decoCollide: { Instance } = {}
local meshIds: { [string]: number } = {}
local inPlayerCharacter = {}
for _, plr in game:GetService("Players"):GetPlayers() do
	if plr.Character then
		inPlayerCharacter[plr.Character] = true
	end
end

local function isCharacterPart(inst: Instance): boolean
	local model = inst:FindFirstAncestorOfClass("Model")
	while model do
		if inPlayerCharacter[model] or model:FindFirstChildOfClass("Humanoid") then
			return true
		end
		model = model:FindFirstAncestorOfClass("Model")
	end
	return false
end

local emitters: { ParticleEmitter } = {}
local beams, trails, highlights = 0, 0, 0
local shadowLights: { Instance } = {}
local disabledHighlights: { Instance } = {}
local lightsPerModel: { [Instance]: number } = {}

for _, inst in CONFIG.root:GetDescendants() do
	if inst:IsA("BasePart") then
		parts += 1
		if inst:IsA("MeshPart") then
			meshParts += 1
			local id = tostring(safeGet(inst, "MeshId") or "")
			meshIds[id] = (meshIds[id] or 0) + 1
			if safeGet(inst, "CollisionFidelity") == Enum.CollisionFidelity.PreciseConvexDecomposition then
				table.insert(preciseCollision, inst)
			end
			if safeGet(inst, "RenderFidelity") == Enum.RenderFidelity.Precise then
				table.insert(preciseRender, inst)
			end
		elseif inst:IsA("UnionOperation") then
			unions += 1
		end
		if not inst.Anchored and not isCharacterPart(inst) and #inst:GetJoints() == 0 then
			table.insert(unanchored, inst)
		end
		if inst.Transparency >= 0.99 and inst.CanCollide and inst.CanQuery then
			-- invisible walls are fine, but they rarely need CanQuery
			table.insert(decoCollide, inst)
		end
	elseif inst:IsA("ParticleEmitter") then
		table.insert(emitters, inst)
	elseif inst:IsA("Beam") then
		beams += 1
	elseif inst:IsA("Trail") then
		trails += 1
	elseif inst:IsA("Highlight") then
		highlights += 1
		if not (inst :: Highlight).Enabled then
			table.insert(disabledHighlights, inst)
		end
	elseif inst:IsA("Light") then
		if (inst :: Light).Shadows and (inst :: Light).Enabled then
			table.insert(shadowLights, inst)
		end
		local owner = inst:FindFirstAncestorOfClass("Model")
		if owner and (inst :: Light).Enabled then
			lightsPerModel[owner] = (lightsPerModel[owner] or 0) + 1
		end
	end
end

local uniqueMeshes = 0
for _ in meshIds do
	uniqueMeshes += 1
end

out("== Geometry (" .. pathOf(CONFIG.root) .. ")")
out(
	string.format(
		"  BaseParts: %d  MeshParts: %d (unique MeshIds: %d)  Unions: %d",
		parts,
		meshParts,
		uniqueMeshes,
		unions
	)
)
listSome("Unanchored loose parts (not characters, no joints)", unanchored, "anchor static geometry")
listSome(
	"MeshParts with PreciseConvexDecomposition",
	preciseCollision,
	"expensive; use Box/Hull/Default or proxy parts"
)
listSome("MeshParts with RenderFidelity = Precise", preciseRender, "no LOD; keep for hero assets only")
listSome("Invisible parts with CanCollide+CanQuery", decoCollide, "set CanQuery=false on invisible walls")

-- 3. Effects --------------------------------------------------------------------------------------
local hotEmitters: { Instance } = {}
local longLife: { Instance } = {}
local bigSize: { Instance } = {}
local litGlow: { Instance } = {}
local overMobileCap: { Instance } = {}
local previewTextures: { Instance } = {}
for _, e in emitters do
	if e.Rate > CONFIG.mobileRateCap then
		table.insert(overMobileCap, e)
	end
	if string.find(e.Texture, "vfxpreview", 1, true) then
		table.insert(previewTextures, e)
	end
	if e.Enabled and e.Rate > CONFIG.highParticleRate then
		table.insert(hotEmitters, e)
	end
	if e.Lifetime.Max > CONFIG.longParticleLifetime then
		table.insert(longLife, e)
	end
	if maxOfSequence(e.Size) > CONFIG.bigParticleSize then
		table.insert(bigSize, e)
	end
	if e.LightEmission >= 0.9 and e.LightInfluence > 0.5 then
		table.insert(litGlow, e)
	end
end
out("== Effects")
out(
	string.format(
		"  ParticleEmitters: %d (budget %d)  Beams: %d  Trails: %d",
		#emitters,
		CONFIG.emitterBudget,
		beams,
		trails
	)
)
out(string.format("  Highlights: %d (client shows ~%d at once; extras are ignored)", highlights, CONFIG.highlightLimit))
listSome("Enabled emitters with high Rate", hotEmitters, "overdraw/CPU; prefer Emit() bursts")
listSome("Emitters with very long Lifetime", longLife)
listSome("Emitters with huge Size", bigSize, "overdraw")
listSome(
	"Additive glow layers lit by the scene (LightEmission≈1, LightInfluence>0.5)",
	litGlow,
	"glows usually want LightInfluence 0"
)
listSome("Enabled lights with Shadows", shadowLights, string.format("budget ~%d", CONFIG.shadowLightBudget))
listSome("Disabled Highlights", disabledHighlights, "still take a slot of the 255: delete the ones you won't reuse")
listSome(
	"Emitters with Rate above the mobile cap",
	overMobileCap,
	"phones cap at ~100/s: add emitters or bigger particles"
)
listSome(
	"Emitters using local vfxpreview textures",
	previewTextures,
	"exist only in local Studio: upload them or they are invisible live"
)
local brightModels: { Instance } = {}
for model, n in lightsPerModel do
	if n >= CONFIG.brightRoomLights then
		table.insert(brightModels, model)
	end
end
listSome("Models with many enabled lights", brightModels, "light pools add up and blow rooms out; merge or dim")

-- 4. Audio ----------------------------------------------------------------------------------------
local noGroup: { Instance } = {}
local loud: { Instance } = {}
local sounds = 0
for _, inst in game:GetDescendants() do
	local ok, isSound = pcall(function()
		return inst:IsA("Sound")
	end)
	if ok and isSound then
		sounds += 1
		if (inst :: Sound).SoundGroup == nil then
			table.insert(noGroup, inst)
		end
		if (inst :: Sound).Volume > 1 then
			table.insert(loud, inst)
		end
	end
end
local groups = 0
for _, g in SoundService:GetDescendants() do
	if g:IsA("SoundGroup") then
		groups += 1
	end
end
out("== Audio")
out(string.format("  Sounds: %d  SoundGroups under SoundService: %d", sounds, groups))
listSome("Sounds without SoundGroup", noGroup, "they ignore the player's volume settings")
listSome("Sounds with Volume > 1", loud, "clipping risk; raise RollOffMinDistance instead")
out("  SoundService.DefaultListenerLocation = " .. tostring(safeGet(SoundService, "DefaultListenerLocation")))

-- 5. UI -------------------------------------------------------------------------------------------
local offsetOnly: { Instance } = {}
local scaledNoCap: { Instance } = {}
local resetOnSpawn: { Instance } = {}
local listCentered: { Instance } = {}
for _, gui in StarterGui:GetDescendants() do
	if gui:IsA("UIListLayout") and gui.Parent and gui.Parent:IsA("ScrollingFrame") then
		if gui.VerticalAlignment == Enum.VerticalAlignment.Center then
			table.insert(listCentered, gui)
		end
	end
	if gui:IsA("ScreenGui") then
		if gui.ResetOnSpawn then
			table.insert(resetOnSpawn, gui)
		end
	elseif gui:IsA("GuiObject") then
		local s = gui.Size
		local isContainer = gui:IsA("Frame") or gui:IsA("ScrollingFrame") or gui:IsA("CanvasGroup")
		local parentIsScreen = gui.Parent ~= nil and gui.Parent:IsA("LayerCollector")
		if
			(isContainer or parentIsScreen)
			and s.X.Scale == 0
			and s.Y.Scale == 0
			and (s.X.Offset > 120 or s.Y.Offset > 120)
		then
			if
				not gui:FindFirstChildOfClass("UIAspectRatioConstraint")
				and not gui:FindFirstChildOfClass("UISizeConstraint")
			then
				table.insert(offsetOnly, gui)
			end
		end
		if (gui:IsA("TextLabel") or gui:IsA("TextButton") or gui:IsA("TextBox")) and (gui :: any).TextScaled then
			if not gui:FindFirstChildOfClass("UITextSizeConstraint") then
				table.insert(scaledNoCap, gui)
			end
		end
	end
end
out("== UI (StarterGui)")
listSome(
	"Large containers sized by Offset only (no constraints)",
	offsetOnly,
	"breaks on phones/4K; use Scale + constraints"
)
listSome("TextScaled without UITextSizeConstraint", scaledNoCap)
listSome("ScreenGuis with ResetOnSpawn = true", resetOnSpawn, "usually false for HUD/menus")
listSome("Centered UIListLayout inside a ScrollingFrame", listCentered, "list opens scrolled to the middle; use Top")
out(
	"  StarterGui.ScreenOrientation = "
		.. tostring(safeGet(StarterGui, "ScreenOrientation"))
		.. " (Sensor lets phones go portrait)"
)

-- 6. Scripts --------------------------------------------------------------------------------------
local legacy: { Instance } = {}
local scriptsCount = 0
for _, inst in game:GetDescendants() do
	local ok, isScript = pcall(function()
		return inst:IsA("LuaSourceContainer")
	end)
	if ok and isScript then
		scriptsCount += 1
		local okSrc, src = pcall(function()
			return (inst :: any).Source
		end)
		if okSrc and type(src) == "string" then
			-- legacy globals: wait( spawn( delay( not preceded by "task." or a word character
			local s = " " .. src
			if s:find("[^%w_%.]wait%(") or s:find("[^%w_%.]spawn%(") or s:find("[^%w_%.]delay%(") then
				table.insert(legacy, inst)
			end
		end
	end
end
out("== Scripts")
out(string.format("  Scripts/LocalScripts/ModuleScripts: %d", scriptsCount))
listSome("Scripts using legacy wait/spawn/delay", legacy, "use task.wait/task.spawn/task.delay")

local report = table.concat(lines, "\n")
print(report)
return report
