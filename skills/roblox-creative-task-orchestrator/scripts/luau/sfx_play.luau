--!strict
--[[
	sfx_play.luau — client ModuleScript for clean, mixed, varied sound effects (classic Sound API).

	- Buses: one SoundGroup per bus under SoundService (created if missing): Music, SFX, UI, Ambience, Voice.
	- A registry maps keys to asset ids, bus, variants, pitch range, volume, 3D roll-off and a voice cap.
	- Random PlaybackSpeed per play (pitch + speed variation; PitchShiftSoundEffect is deprecated).
	- Pools Sound instances per key; caps simultaneous voices (steals the oldest).
	- 2D sounds play from SoundService; 3D sounds from a temporary Attachment at a position or on a part.

	API:
	  local SFX = require(path.To.sfx_play)
	  SFX.register("SwordHit", { ids = {"rbxassetid://…", "rbxassetid://…"}, bus = "SFX",
	      volume = 0.8, pitch = {0.92, 1.08}, maxVoices = 6, rollOff = {min = 8, max = 90} })
	  SFX.play("SwordHit", { at = position })   -- 3D at a Vector3
	  SFX.play("SwordHit", { on = part })       -- 3D following a part/attachment
	  SFX.play("Click")                          -- 2D
	  SFX.setBusVolume("Music", 0.3)            -- wire this to your settings menu (and save it)
	  SFX.playStep("CoinStreak", step)          -- rising pitch for streaks: 1 + 0.06 * step (capped)

	Server → clients: fire an UnreliableRemoteEvent with (key: string, position: Vector3) and call SFX.play on each client.
]]

local SoundService = game:GetService("SoundService")

local SFX = {}

export type Entry = {
	ids: { string },
	bus: string?,
	volume: number?,
	pitch: { number }?, -- {min, max} PlaybackSpeed
	maxVoices: number?,
	rollOff: { min: number, max: number, mode: Enum.RollOffMode? }?,
	looped: boolean?,
}

local DEFAULT_BUSES = { Music = 0.4, SFX = 0.8, UI = 0.6, Ambience = 0.4, Voice = 0.9 }

local registry: { [string]: Entry } = {}
local active: { [string]: { Sound } } = {}
local lastVariant: { [string]: number } = {}
local rng = Random.new()

local function bus(name: string): SoundGroup
	local existing = SoundService:FindFirstChild(name)
	if existing and existing:IsA("SoundGroup") then
		return existing
	end
	local g = Instance.new("SoundGroup")
	g.Name = name
	g.Volume = DEFAULT_BUSES[name] or 0.8
	g.Parent = SoundService
	return g
end

for name in DEFAULT_BUSES do
	bus(name)
end

function SFX.register(key: string, entry: Entry)
	assert(#entry.ids > 0, "SFX entry needs at least one id")
	registry[key] = entry
	active[key] = active[key] or {}
end

function SFX.setBusVolume(name: string, volume: number)
	bus(name).Volume = math.clamp(volume, 0, 1)
end

local function pickVariant(key: string, count: number): number
	if count == 1 then
		return 1
	end
	local i = rng:NextInteger(1, count)
	if i == lastVariant[key] then
		i = i % count + 1 -- never the same sample twice in a row
	end
	lastVariant[key] = i
	return i
end

local function cleanup(key: string, sound: Sound, holder: Instance?)
	local list = active[key]
	local idx = table.find(list, sound)
	if idx then
		table.remove(list, idx)
	end
	sound:Destroy()
	if holder then
		holder:Destroy()
	end
end

function SFX.play(key: string, options: { at: Vector3?, on: Instance?, speed: number?, volume: number? }?): Sound?
	local entry = registry[key]
	if not entry then
		warn(`[SFX] unknown key: {key}`)
		return nil
	end
	local list = active[key]
	local maxVoices = entry.maxVoices or 4
	while #list >= maxVoices do
		local oldest = list[1]
		cleanup(key, oldest, if oldest.Parent and oldest.Parent.Name == "_SFXAt" then oldest.Parent else nil)
	end

	local sound = Instance.new("Sound")
	sound.Name = key
	sound.SoundId = entry.ids[pickVariant(key, #entry.ids)]
	sound.SoundGroup = bus(entry.bus or "SFX")
	sound.Volume = (options and options.volume) or entry.volume or 0.7
	sound.Looped = entry.looped == true
	local pitch = entry.pitch
	local speed = (options and options.speed)
		or (if pitch then pitch[1] + rng:NextNumber() * (pitch[2] - pitch[1]) else 1)
	sound.PlaybackSpeed = speed
	if entry.rollOff then
		sound.RollOffMode = entry.rollOff.mode or Enum.RollOffMode.InverseTapered
		sound.RollOffMinDistance = entry.rollOff.min
		sound.RollOffMaxDistance = entry.rollOff.max
	end

	local holder: Instance? = nil
	if options and options.at then
		local att = Instance.new("Attachment")
		att.Name = "_SFXAt"
		att.WorldPosition = options.at
		att.Parent = workspace.Terrain
		holder = att
		sound.Parent = att
	elseif options and options.on then
		sound.Parent = options.on
	else
		sound.Parent = SoundService
	end

	table.insert(list, sound)
	if not sound.Looped then
		sound.Ended:Once(function()
			cleanup(key, sound, holder)
		end)
	end
	sound:Play()
	return sound
end

local streak: { [string]: number } = {}
function SFX.playStep(key: string, step: number?, options: { at: Vector3?, on: Instance? }?): Sound?
	local n = step or ((streak[key] or 0) + 1)
	streak[key] = n
	local speed = math.min(1 + 0.06 * (n - 1), 1.6)
	return SFX.play(key, { at = options and options.at, on = options and options.on, speed = speed })
end

function SFX.resetStep(key: string)
	streak[key] = 0
end

return SFX
