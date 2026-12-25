--!strict
-- Colour roles, not hex literals at the call site.
-- Replace the values from a reference. Do not add an eighth role.

local Palette = {
	background = Color3.fromRGB(16, 19, 26),
	surface = Color3.fromRGB(26, 31, 43),
	stroke = Color3.fromRGB(43, 52, 68),
	text = Color3.fromRGB(232, 237, 247),
	muted = Color3.fromRGB(154, 163, 178),
	accent = Color3.fromRGB(110, 231, 183),
	danger = Color3.fromRGB(224, 90, 90),
}

local Type = {
	title = 28,
	heading = 20,
	body = 16,
	number = 24,
}

local Shape = {
	radius = 8,
	stroke = 1.5,
	padding = 16,
	gap = 8,
}

return {
	Palette = Palette,
	Type = Type,
	Shape = Shape,
}
