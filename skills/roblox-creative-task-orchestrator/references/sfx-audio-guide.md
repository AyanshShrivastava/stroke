# SFX and audio guide (Roblox)

How to design, route, mix and trigger sound in Roblox. Two systems coexist; pick one per feature and follow what the project already uses.

| | Classic `Sound` | Audio API (current) |
|---|---|---|
| Objects | `Sound` (+ `SoundGroup`, `*SoundEffect` children) | `AudioPlayer` → `Wire` → effects/`AudioFader` → `AudioEmitter` … `AudioListener` → `AudioDeviceOutput` |
| Good for | Simple games, existing code, quick UI clicks | Mixing graphs, per-bus effects, voice chat processing, analyzers, text-to-speech, acoustic simulation |
| Spatial | Parent to a part/attachment | `AudioEmitter` on the part, default `AudioListener` from `SoundService.ListenerLocation` |
| Status | Supported, documented as "legacy" next to the Audio API | Recommended for new mixing work |

Deprecated: `PitchShiftSoundEffect` (use `PlaybackSpeed` for pitch+speed variation, or `AudioPitchShifter` in the Audio API). `AudioPlayer.AssetId` → use `AudioPlayer.Asset`.

## 1. Mix architecture (set it up once)

Buses, by role. Each has its own volume and the player can change Music and SFX separately.

| Bus | Contains | Start volume | Notes |
|---|---|---|---|
| Master | everything | 1.0 | Optional limiter/compressor on the Audio API output |
| Music | loops, stingers | 0.35-0.5 | Duck −30-50% during dialogue/cutscenes |
| SFX | combat, abilities, pickups | 0.7-0.8 | Highest priority for gameplay feedback |
| UI | clicks, hovers, purchases, notifications | 0.5-0.6 | 2D, client-only |
| Ambience | wind, water, crowd, room tones | 0.3-0.5 | Loops on persistent emitters |
| Voice/Dialogue | VO, TTS | 0.8-1.0 | Ducks Music |

- **Classic:** one `SoundGroup` per bus under `SoundService`; set `sound.SoundGroup = bus` on every Sound. A Sound without a SoundGroup ignores the player's volume settings: `scripts/luau/qa_audit.luau` flags these.
- **Audio API:** one `AudioFader` per bus; `AudioPlayer → Wire → bus fader → Wire → master fader → Wire → AudioDeviceOutput`. Insert `AudioEqualizer`, `AudioCompressor`, `AudioReverb`, `AudioLimiter` on the bus, not per sound.
- Save the player's Music/SFX/UI volumes (attributes or DataStore) and apply them to the buses on join.

## 2. Designing a sound by layers

A satisfying gameplay sound is 2-4 short layers started on the same frame (or a few ms apart), each covering a frequency band and a time slice:

| Layer | Role | Example for a sword hit |
|---|---|---|
| Transient | The click/crack that says "now" (0-30 ms) | Metal tick, snap |
| Body | The weight (50-300 ms) | Low thump, flesh impact |
| Tail | Space and decay (0.3-1.5 s) | Short reverb ring, debris |
| Sweetener | Identity/fantasy | Magic shimmer, elemental crackle |

Rules:
- **Anticipation sounds** (charge, whoosh) start before the impact, like VFX anticipation. Rising pitch builds tension; the impact resets it.
- **Variation:** never play the exact same sample twice in a row for frequent sounds (footsteps, hits, coins). Use 3-5 variants and a random `PlaybackSpeed` in 0.92-1.08 (±8% ≈ ±1.4 semitones). For combos or coin streaks, step the pitch up (1.0, 1.06, 1.12 …) and reset after a pause.
- **Loudness hierarchy:** the player's own actions > threats near the player > UI > ambience > music. Big moments get space: briefly duck music and ambience (0.1-0.3 s attack, 0.5-1 s release).
- **Length:** UI clicks < 0.15 s; hits 0.2-0.6 s; ability casts ≤ 1.5 s; stingers 2-5 s.
- **Cinematics:** score and SFX on one timeline; music cue at the cut, impacts on frames, room tone under dialogue.

## 3. Spatial (3D) sound

Classic `Sound` parented to a `BasePart` or `Attachment` is 3D; parented to `SoundService`, a ScreenGui or the camera it is 2D.

| Property | Meaning | Typical |
|---|---|---|
| `RollOffMode` | `Inverse` (realistic, long tail), `Linear`, `LinearSquare`, `InverseTapered` (inverse near min, linear-square near max: natural and still reaches 0) | `InverseTapered` for most SFX |
| `RollOffMinDistance` | Full volume inside this radius (was `EmitterSize`) | 5-15 studs; too small (≈0) makes Inverse/InverseTapered sounds seem silent |
| `RollOffMaxDistance` | Silent beyond (was `MaxDistance`) | Footsteps 40-60, hits 60-100, explosions 150-300, ambience loops 80-200 |

- Rule of thumb: `RollOffMinDistance` ≈ ¼ of max for gameplay sounds that must stay audible near the edge.
- Audio API: `AudioEmitter` on the part, distance curve via `AudioEmitter:SetDistanceAttenuation`, `AudioInteractionGroup` to scope who hears what.
- **Acoustic simulation** (Audio API): `SoundService.AcousticSimulationEnabled = true`; walls muffle, rooms reverb. Set `BasePart.AudioCanCollide = false` on decoration and invisible walls that shouldn't block sound. Classic Sounds join this only through the "Sounds use wiring" beta.
- Streaming: a Sound in a part that streams out stops. Keep ambience in persistent models or `SoundService`.

## 4. Triggering sound from Luau cleanly

- **Who plays it:** local feedback (UI, the player's own footsteps, their hits) on the **client**; events everyone must hear (explosion, boss roar) → server fires a remote with a sound key + position and each client plays it locally (respects each client's volume settings). Server-played Sounds replicate to all but bypass per-client mixing; use sparingly.
- **One module** (see `scripts/luau/sfx_play.luau`) that maps keys to asset ids, buses, variants, pitch ranges and roll-off, pools Sound instances, and destroys one-shots on `Ended`.
- **UI:** `SoundService:PlayLocalSound(sound)` for clicks.
- **Preload** only critical sounds with `ContentProvider:PreloadAsync` (preloading everything slows joins).
- **Animation sync:** play footsteps and impact sounds from animation markers (`GetMarkerReachedSignal`), the same signal as the VFX.
- **Limit voices:** cap simultaneous instances per key (e.g. 4 footsteps, 6 hits); steal the oldest.

## 5. Assets and permissions

- Use audio owned by the experience owner (user or group) or Creator Store audio marked free-to-use. Private audio from other creators fails silently in live servers (check Output for load/permission errors).
- Uploads are auto-classified as sound effect or song; check length/size limits on the Creator Hub before batch uploads.

## 6. Checklist

- [ ] Every Sound has a `SoundGroup` (or every AudioPlayer is wired through a bus fader).
- [ ] Music/SFX/UI volume sliders exist and persist; mute works.
- [ ] Frequent sounds have variants and random `PlaybackSpeed`; no machine-gun repetition.
- [ ] 3D sounds use sensible `RollOffMode`/min/max; nothing important is inaudible at play distance.
- [ ] Sounds triggered from markers/events, not from guessed waits.
- [ ] No server-played Sounds where a client-local play would do.
- [ ] Ducking during dialogue/cutscenes; music loops seamlessly.
- [ ] One-shots destroyed after `Ended`; pools capped; no leaks in Scene Analysis (Sounds memory category).
- [ ] Asset permissions verified in a live test (not only Studio).

## Sources

Creator Hub: Sound objects, SoundGroup, RollOffMode, PitchShiftSoundEffect (deprecated), Audio API pages (checked 2026-12). Audio API patterns summarised from EL4CTEO/roblox-skills `roblox-audio` (MIT). Layering and mixing guidance: craft knowledge.
