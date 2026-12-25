-- Drive (Script, server side), parented to the vehicle Model. From the BLAZE demo, tested in playtest.
-- Expects: Model > Chassis (BasePart) > PromptAttachment > DrivePrompt (ProximityPrompt, key E),
-- Model > DriverSeat (VehicleSeat), HingeConstraints named "Motor" (one per wheel, Attachment0 axis = model -X),
-- CylindricalConstraints (one per wheel, steering servo) with a boolean attribute "Front",
-- optional ParticleEmitters named "Smoke". See reference/vehicule.md for the full rig.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

local model = script.Parent
local chassis = model:WaitForChild("Chassis")
local seat = model:WaitForChild("DriverSeat")
local prompt = chassis:WaitForChild("PromptAttachment"):WaitForChild("DrivePrompt")

local MAX_SPEED = 75 -- studs/s
local REVERSE_SPEED = 30
local WHEEL_RADIUS = 2.3
local DRIVE_TORQUE = 22000
local COAST_TORQUE = 1500
local STEER_FRONT = math.rad(28)
local STEER_REAR = math.rad(14)
local REAR_STEER_CUTOFF = 45 -- studs/s
local FLIP_DELAY = 2.5

local motors, struts, smoke, parts = {}, {}, {}, {}
for _, d in ipairs(model:GetDescendants()) do
	if d:IsA("HingeConstraint") and d.Name == "Motor" then
		table.insert(motors, d)
	elseif d:IsA("CylindricalConstraint") then
		table.insert(struts, d)
	elseif d:IsA("ParticleEmitter") and d.Name == "Smoke" then
		table.insert(smoke, d)
	elseif d:IsA("BasePart") then
		table.insert(parts, d)
	end
end

local hidden = {}
local function setCharacterHidden(character, hide)
	if hide then
		for _, d in ipairs(character:GetDescendants()) do
			if (d:IsA("BasePart") or d:IsA("Decal")) and d.Transparency < 1 then
				hidden[d] = d.Transparency
				d.Transparency = 1
			end
		end
	else
		for d, t in pairs(hidden) do
			if d.Parent then d.Transparency = t end
		end
		table.clear(hidden)
	end
end

local function setOwner(player)
	local roots = {}
	for _, p in ipairs(parts) do
		local root = p.AssemblyRootPart
		if root and not roots[root] and not root.Anchored then
			roots[root] = true
			if player then
				root:SetNetworkOwner(player)
			else
				root:SetNetworkOwnershipAuto()
			end
		end
	end
end

local driverCharacter
seat:GetPropertyChangedSignal("Occupant"):Connect(function()
	local humanoid = seat.Occupant
	if humanoid then
		driverCharacter = humanoid.Parent
		prompt.Enabled = false
		setCharacterHidden(driverCharacter, true)
		setOwner(Players:GetPlayerFromCharacter(driverCharacter))
	else
		if driverCharacter then setCharacterHidden(driverCharacter, false) end
		driverCharacter = nil
		prompt.Enabled = true
		setOwner(nil)
	end
end)

prompt.Triggered:Connect(function(player)
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if humanoid and humanoid.Health > 0 and not seat.Occupant and not humanoid.SeatPart then
		seat:Sit(humanoid)
	end
end)

local flipTime = 0
RunService.Heartbeat:Connect(function(dt)
	local throttle = seat.Occupant and seat.ThrottleFloat or 0
	local steer = seat.Occupant and seat.SteerFloat or 0
	local speed = chassis.CFrame.LookVector:Dot(chassis.AssemblyLinearVelocity)

	local target = throttle >= 0 and throttle * MAX_SPEED or throttle * REVERSE_SPEED
	for _, motor in ipairs(motors) do
		motor.AngularVelocity = target / WHEEL_RADIUS
		motor.MotorMaxTorque = throttle ~= 0 and DRIVE_TORQUE or COAST_TORQUE
	end

	-- less steering at top speed so it slides instead of rolling over;
	-- rear steering only helps at low speed
	local speedRatio = math.clamp(math.abs(speed) / MAX_SPEED, 0, 1)
	local frontScale = 1 - 0.7 * speedRatio
	local rearScale = 1 - math.clamp(math.abs(speed) / REAR_STEER_CUTOFF, 0, 1)
	for _, strut in ipairs(struts) do
		if strut:GetAttribute("Front") then
			strut.TargetAngle = math.deg(-steer * STEER_FRONT * frontScale)
		else
			strut.TargetAngle = math.deg(steer * STEER_REAR * rearScale)
		end
	end

	for _, emitter in ipairs(smoke) do
		emitter.Rate = 6 + 34 * math.abs(throttle)
	end

	-- put it back on its wheels if it stays on its side, its roof or against a wall
	if chassis.CFrame.UpVector.Y < 0.6 and chassis.AssemblyLinearVelocity.Magnitude < 8 then
		flipTime += dt
		if flipTime > FLIP_DELAY then
			flipTime = 0
			local look = chassis.CFrame.LookVector * Vector3.new(1, 0, 1)
			if look.Magnitude < 0.1 then look = Vector3.new(0, 0, -1) end
			local pos = chassis.Position + Vector3.new(0, 6, 0)
			model:PivotTo(CFrame.lookAt(pos, pos + look.Unit))
		end
	else
		flipTime = 0
	end
end)
