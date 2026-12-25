--!strict
-- A starting point for an overcast, blue, anime-adjacent exterior.
-- Walk the map before you treat any of these numbers as final.
-- See docs/lighting.md for what each property actually changes.

local Lighting = game:GetService("Lighting")

Lighting.ClockTime = 15.5
Lighting.Brightness = 1.4
Lighting.Ambient = Color3.fromRGB(70, 90, 120)
Lighting.OutdoorAmbient = Color3.fromRGB(90, 120, 160)
Lighting.ColorShift_Top = Color3.fromRGB(180, 210, 235)
Lighting.ColorShift_Bottom = Color3.fromRGB(40, 50, 70)
Lighting.EnvironmentDiffuseScale = 0.6
Lighting.EnvironmentSpecularScale = 0.15

local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere") or Instance.new("Atmosphere")
atmosphere.Name = "ReferenceAtmosphere"
atmosphere.Density = 0.3
atmosphere.Offset = 0.15
atmosphere.Haze = 1.5
atmosphere.Color = Color3.fromRGB(170, 200, 230)
atmosphere.Decay = Color3.fromRGB(90, 120, 160)
atmosphere.Parent = Lighting

local bloom = Lighting:FindFirstChildOfClass("BloomEffect") or Instance.new("BloomEffect")
bloom.Name = "ReferenceBloom"
bloom.Intensity = 0.6
bloom.Size = 24
bloom.Threshold = 1.6
bloom.Parent = Lighting
