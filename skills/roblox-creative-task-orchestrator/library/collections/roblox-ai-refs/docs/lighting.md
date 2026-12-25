# Lighting

Most of the difference between a flat Roblox map and one that looks finished is
in `Lighting`, not in more parts. Match the colour script there first.

## The properties that do the work

| Property | What it actually changes |
| :--- | :--- |
| `ClockTime` | Sun direction and the colour of the sun itself |
| `Brightness` | How hard the sun hits. 1-2 for overcast, 2-3 for a clear day |
| `Ambient` | The colour of shadow. This is the one people leave grey |
| `OutdoorAmbient` | The colour of outdoor shadow, which is usually cooler than `Ambient` |
| `ColorShift_Top` | A tint on upward-facing surfaces. Use it for the sky colour |
| `ColorShift_Bottom` | A tint on downward-facing surfaces. Use it for ground bounce |
| `EnvironmentDiffuseScale` | How much the skybox colours the scene. 0 is a studio, 1 is outside |
| `EnvironmentSpecularScale` | How much the skybox shows in reflections. Keep it low on stylised work |
| `ExposureCompensation` | A stop of brightness. Prefer this to raising `Brightness` past 3 |

## Atmosphere and bloom

`Atmosphere` does the depth that a screenshot has and a baseplate does not.

| Property | Starting point | Too far |
| :--- | :--- | :--- |
| `Density` | 0.25-0.4 for a street, 0.1 for a clear field | Above 0.6 the map disappears |
| `Offset` | 0.1-0.25 | High values fog the camera |
| `Haze` | 1-2 | Above 5 the sky goes milky |
| `Color` | The shadow colour, slightly lighter | A saturated colour reads as a tinted lens |
| `Decay` | A darker version of `Color` | Black, which kills the sky |

`Bloom` sells lanterns and neon. `Intensity` 0.4-1, `Size` 24, `Threshold` 1-2.
If the whole map glows, the threshold is too low. Bloom is for the lights, not
for the walls.

## Reading a reference for light

1. Find the sun. The shadow direction on the ground is enough.
2. Name the shadow colour. It is almost never grey and never black.
3. Name the light colour. Warm for late day, cool for overcast, neutral for noon.
4. Look at the horizon. If distant geometry is desaturated, that is fog, not a
   different material.
5. Look for bloom. A lamp brighter than the sky is bloom, not a brighter part.

## A starting point for the shrine parking lot

The reference is an overcast anime blue, with warm lamps and no hard sun.

```lua
local Lighting = game:GetService("Lighting")

Lighting.ClockTime = 15.5
Lighting.Brightness = 1.4
Lighting.Ambient = Color3.fromRGB(70, 90, 120)
Lighting.OutdoorAmbient = Color3.fromRGB(90, 120, 160)
Lighting.ColorShift_Top = Color3.fromRGB(180, 210, 235)
Lighting.ColorShift_Bottom = Color3.fromRGB(40, 50, 70)
Lighting.EnvironmentDiffuseScale = 0.6
Lighting.EnvironmentSpecularScale = 0.15
```

Then an `Atmosphere` with a blue `Color`, density around 0.3, and a `Bloom` with
the threshold high enough that only the lamps and the lanterns bloom.

This is a starting point, not a preset to ship. Walk the map and adjust
`Density` until the gate reads and the mountain is a silhouette.

## What not to do

- Do not light a map with neon parts. Neon is a material for signs, not a
  substitute for `Lighting`.
- Do not leave `Ambient` at the default grey. That is why generated maps look
  like they were built in a warehouse.
- Do not stack `ColorCorrection`, `Bloom`, `SunRays` and `DepthOfField` because
  a reference had all of them. Add one, see if it did the job, then decide.
- Do not colour-correct so hard that UI text, which is not affected the same
  way, no longer matches the world.
