--!strict
--[[
	vfx_play.luau — client ModuleScript that plays effect templates on one clock.

	Put it in ReplicatedStorage (e.g. ReplicatedStorage.Shared.VFX) and effect templates in
	ReplicatedStorage.Assets.VFX (a Model/Folder per effect; emitters disabled).

	Attributes it reads (the convention most community VFX editors use):
	  ParticleEmitter: EmitCount (burst size), EmitDelay (s from effect start), EmitDuration (enable at Rate for s)
	  Beam / Trail:    EmitDelay, EmitDuration (enabled for s)
	  Point/Spot/SurfaceLight: EmitDelay, EmitDuration (brightness fades to 0 over s)
	  Effect root:     EffectDuration (override total length)
	Emitters without EmitCount or EmitDuration are left as they are (always-on auras).

	API:
	  local VFX = require(path.To.vfx_play)
	  local handle = VFX.play("SlashImpact", cframe, { timeScale = 1, parent = workspace })
	  handle.stop()                -- end now and clean up
	  handle.done                  -- true once finished
	  VFX.emitOn(instance)         -- fire emitters already on a weapon/character (no clone, nothing destroyed)

	Server → clients: fire an UnreliableRemoteEvent with (effectName: string, cf: CFrame); each client calls VFX.play.
	Never send instances; never make damage wait on an effect.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local VFX = {}

local TEMPLATE_ROOT_PATH = { "Assets", "VFX" }
local MAX_BURST = 500

local function templateRoot(): Instance?
	local node: Instance? = ReplicatedStorage
	for _, name in TEMPLATE_ROOT_PATH do
		node = node and node:FindFirstChild(name)
	end
	return node
end

local function num(inst: Instance, attr: string, default: number): number
	local v = inst:GetAttribute(attr)
	return if type(v) == "number" then v else default
end

export type Handle = {
	stop: () -> (),
	done: boolean,
	root: Instance,
}

local function schedule(delaySeconds: number, timeScale: number, fn: () -> ())
	if delaySeconds <= 0 then
		fn()
	else
		task.delay(delaySeconds / timeScale, fn)
	end
end

-- Plays every attributed element under `root`. Returns the effect length in seconds (real time).
local function drive(root: Instance, timeScale: number, alive: () -> boolean): number
	local length = 0
	for _, inst in root:GetDescendants() do
		local delayS = num(inst, "EmitDelay", 0)
		if inst:IsA("ParticleEmitter") then
			local count = inst:GetAttribute("EmitCount")
			local duration = inst:GetAttribute("EmitDuration")
			inst.TimeScale = inst.TimeScale * timeScale
			if type(count) == "number" then
				schedule(delayS, timeScale, function()
					if alive() then
						inst:Emit(math.clamp(math.floor(count), 0, MAX_BURST))
					end
				end)
				length = math.max(length, delayS + inst.Lifetime.Max)
			elseif type(duration) == "number" then
				schedule(delayS, timeScale, function()
					if alive() then
						inst.Enabled = true
						task.delay(duration / timeScale, function()
							inst.Enabled = false
						end)
					end
				end)
				length = math.max(length, delayS + duration + inst.Lifetime.Max)
			end
		elseif inst:IsA("Beam") or inst:IsA("Trail") then
			local duration = inst:GetAttribute("EmitDuration")
			if type(duration) == "number" then
				inst.Enabled = false
				schedule(delayS, timeScale, function()
					if alive() then
						inst.Enabled = true
						task.delay(duration / timeScale, function()
							inst.Enabled = false
						end)
					end
				end)
				local tail = if inst:IsA("Trail") then inst.Lifetime else 0
				length = math.max(length, delayS + duration + tail)
			end
		elseif inst:IsA("Light") then
			local duration = inst:GetAttribute("EmitDuration")
			if type(duration) == "number" then
				local light = inst :: Light
				local brightness = light.Brightness
				light.Enabled = false
				schedule(delayS, timeScale, function()
					if alive() then
						light.Enabled = true
						light.Brightness = brightness
						TweenService:Create(
							light,
							TweenInfo.new(duration / timeScale, Enum.EasingStyle.Quad, Enum.EasingDirection.Out),
							{
								Brightness = 0,
							}
						):Play()
					end
				end)
				length = math.max(length, delayS + duration)
			end
		end
	end
	local override = root:GetAttribute("EffectDuration")
	if type(override) == "number" then
		length = override
	end
	return length / timeScale
end

function VFX.play(effectName: string, cf: CFrame, options: { timeScale: number?, parent: Instance? }?): Handle?
	local templates = templateRoot()
	local template = templates and templates:FindFirstChild(effectName)
	if not template then
		warn(`[VFX] template not found: {effectName}`)
		return nil
	end
	local timeScale = (options and options.timeScale) or 1
	local clone = template:Clone()
	for _, d in clone:GetDescendants() do
		if d:IsA("BasePart") then
			d.Anchored = true
			d.CanCollide = false
			d.CanTouch = false
			d.CanQuery = false
			d.CastShadow = false
		end
	end
	if clone:IsA("Model") then
		clone:PivotTo(cf)
	elseif clone:IsA("BasePart") then
		clone.CFrame = cf
	end
	clone.Parent = (options and options.parent) or workspace

	local handle: Handle
	handle = {
		done = false,
		root = clone,
		stop = function()
			if not handle.done then
				handle.done = true
				clone:Destroy()
			end
		end,
	}
	local length = drive(clone, timeScale, function()
		return not handle.done
	end)
	task.delay(length + 0.1, handle.stop)
	return handle
end

function VFX.emitOn(root: Instance, timeScale: number?)
	local scale = timeScale or 1
	-- remember TimeScale so repeated calls don't compound it
	local saved: { [ParticleEmitter]: number } = {}
	for _, d in root:GetDescendants() do
		if d:IsA("ParticleEmitter") then
			saved[d] = d.TimeScale
		end
	end
	local length = drive(root, scale, function()
		return root.Parent ~= nil
	end)
	task.delay(length, function()
		for e, ts in saved do
			if e.Parent then
				e.TimeScale = ts
			end
		end
	end)
end

return VFX
