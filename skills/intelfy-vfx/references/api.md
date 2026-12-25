# Read-only API

Use https://naagstudio.com/api/vfx/v1 without a login or key. Each public IP has 10 requests per rolling 60 seconds across all routes, including file downloads. Read X-RateLimit-Remaining and on HTTP 429 wait for Retry-After in seconds. A search, detail and three downloads use five requests. The client rejects redirects and checks file digests. IDs 1–5000 include both a flipbook and a native 3D model. Check native3d.module for the shared ReliefFX module or an individual Relief<ID> module. Individual modules carry their own baked animation. IDs 7051–8150 are native 3D. Use --format native3d, remake or flipbook to filter searches.

- GET /search?q=glowing%20ice%20punch&limit=5 returns total, offset and results containing the ID, name, gameplay usage and detail URL. Use similar=4709 instead of q to request neighbors. Use limit 1–50 and offset to paginate. The search handles IDs, synonyms and semantic matches.
- GET /facets lists families, packs, colors and effect count.
- GET /effects/4709 returns available assets, runtime files, size in studs, FPS and attachment settings. Asset URLs already include the API prefix.
- GET /effects/4709/files/flipbook downloads the transparent grid. Other supported asset names include preview, clean (if a character demo exists), poster, master (where available) and blender. Preserve filenames and sibling Blender and Flipbooks folders for linked scenes.
- GET /runtime/FieldFX.luau and GET /runtime/FieldFX.rbxmx supply the shared player. The CLI names are luau and rbxmx.

Check parameters on 400 and available files or ID on 404. Respect Retry-After on 429. Stop on unexpected digests. Avoid retrieving the full library to answer a search.

## Request budget and usage

Use the installed `scripts/vfx.py` client for searches and downloads. It includes `Intelfy-VFX/<VERSION>` in the User-Agent on each NAAG Studio request. Only searches can add `X-Intelfy-VFX-Category`, a single recognized category such as `punch` or `trail`. Unknown terms are omitted. The result offset is already part of the search URL. There is no separate analytics request. Set `INTELFY_VFX_SEARCH_CONTEXT=0` to omit the category. The API still needs the search query to rank results. Send only a generic effect description. The version checker contacts the official GitHub manifest separately and never sends the query.

A search followed by `fetch --asset flipbook clean luau` takes five requests with an empty cache. Reusing that directory for `install` takes one more metadata request to check for changed files. On a 429, wait for the indicated interval before resuming. Keep successful files in the cache. If the service reports a different digest, keep the previous files and start a new cache for the revision.

## Search and installation fields

Search returns `total`, `offset` and `results`. Use the result's `usage`, `actor`, `loop`, `continuous`, `pack`, `family` and `hue` to choose a match. The `q` and `similar` parameters are mutually exclusive. Use `--actor true` for character previews and `--continuous true` for a sustained emitter.

Flipbook detail includes `seconds` and `roblox` settings for the 8×8 sheet. Use `fps`, `size` and `lockedToPart` to check timing, scale and movement. For native geometry use `--asset model` with `preview3d` or `poster3d` on remakes, and `preview` or `poster` on native-only IDs. Each entry in `assets` or `runtime` has a relative `url`, `sha256` and `filename`. Validate the expected NAAG Studio path, file type and digest before installing. The separate Roblox uploader uses the creator's Open Cloud credential only for authorized Roblox requests.
