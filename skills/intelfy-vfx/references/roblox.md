# Roblox integration

## Obtain the image ID

When the experience already uses the same texture, reuse the matching Image ID from the game's registry. Keep a record of the catalog ID, hash, creator and resulting image ID.

For manual import use Asset Manager in Studio under the experience owner. Import the verified flipbook and copy the Image ID. Use the PNG with 8×8 cells, even if the effect includes a higher-resolution master or actor preview.

For an authorized new upload, use a Roblox Open Cloud key scoped to asset creation and operation reads for the intended creator. Supply it through ROBLOX_OPEN_CLOUD_API_KEY only to the uploader. Confirm which creator owns the experience and use --group or --user with its numeric ID. Skip uploading if permission or ownership is unclear. See the [Roblox Assets API](https://create.roblox.com/docs/cloud/guides/usage-assets).

    python3 scripts/upload_image.py 4709 --out "$HOME/.cache/intelfy/4709" --group "$GROUP_ID"

This submits one Image at zero expected price and polls the operation. Repeating with the same directory and creator resumes a saved operation or returns its recorded result. If the server's response was lost, check Creator Dashboard before making another submission. Respect moderation and verify that the experience can load the image. Never place the Roblox key in game scripts or send it to NAAG Studio.

## Playback

The wrapper uses the library's FieldFX module. The optional second and third arguments to play, create and loop set width in studs and rotation in degrees. A grid contains 64 tiles. The nominal playback time is 64 divided by the reported FPS. Use the runtime's preset width initially, then adjust for the camera and character scale.

For a frequent hit use FX.create(attachment) once, call emitter:Emit(1) on each confirmed contact, then destroy it on unequip or teardown. FX.play creates a disposable emitter. The underlying LockedToPart setting is available in the effect metadata. Position a world-space impact relative to the surface normal. Place a tracked effect on the appropriate rig attachment. A baked trail occupies one billboard, so use a native Trail when the game needs geometry that follows a changing path.

For continuous effects only, FX.loop returns a running emitter. Call emitter:Destroy() when leaving the zone, unequipping or despawning. Some looping previews support only a single pass through FieldFX. Filter by continuous=true when sustained playback is essential.

Use [ParticleFlipbookLayout](https://create.roblox.com/docs/reference/engine/enums/ParticleFlipbookLayout) Grid8x8 and test the actual device quality settings. A successful Rojo build alone does not verify texture permissions, moderation or visuals.
