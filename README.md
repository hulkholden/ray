# Ray

Explore two spacecraft decks in a first-person WebGPU raytracer. The renderer adapts its resolution while you move, then accumulates light samples as you stand still. Try looking down the length of the Gallery to see the instrument banks reflected in the polished floor.

| [Open Deck 07 · Operations](https://hulkholden.github.io/ray/) | [Open Deck 03 · Gallery](https://hulkholden.github.io/ray/#gallery) |
| --- | --- |
| [![Operations deck with light spilling through the floor grille](src/previews/operations.jpg)](docs/operations.jpg) | [![Gallery with starlight and reflections of the airlock](src/previews/gallery.jpg)](docs/gallery.jpg) |

## Run locally

Use Bun and Node.js 22 or newer. Open the local URL printed by Vite in a browser with hardware-accelerated WebGPU. A deployed copy needs HTTPS. All models and textures load locally.

```sh
bun install --frozen-lockfile
bun run dev
```

The deck selector is in the upper left. The URL fragments `#operations` and `#gallery` let you open a specific deck. The sliders button opens Render settings.

`bun run test` runs the CPU tests. `bun run build` produces a static site in `dist/` with relative asset paths. Run `bun run preview` to check that build locally.

## Publishing to GitHub Pages

Pushing a tag matching `v*` starts the [Pages workflow](.github/workflows/pages.yml). It runs the tests, builds the tagged commit and deploys `dist/` to [Ray](https://hulkholden.github.io/ray/). Branch pushes and tag deletions skip deployment.

For the next release, update `version` in `package.json`, commit the change and push the release commit to `main`. Tag that commit with the matching version and push the tag.

```sh
git tag -a v0.0.2 -m "Release v0.0.2"
git push origin refs/tags/v0.0.2
```

Follow the [deployment on GitHub Actions](https://github.com/hulkholden/ray/actions/workflows/pages.yml).

## Controls

| Action | Input |
| --- | --- |
| Walk or strafe | W A S D |
| Look | Drag or use arrow keys |
| Capture or release mouse | Click scene or press Esc |
| Sprint | Hold Shift |
| Switch decks | 1 or 2 |
| Toggle free camera | C |
| Switch primary rays between Hybrid and Ray traced | P |
| Descend or ascend in flight | Q or E |
| Return to the starting view | R |
| Cabin sound and footsteps | M |
| Hide or restore the interface | I |
| Controls | H |

In free camera mode, forward motion follows your gaze and passes through geometry. Press C again to restore your last safe walking pose. On touchscreens, drag on the left half to move and swipe on the right to look.

## Comparing primary rays

Press **P**, click the orange mode name beside the FPS counter, or use **Render settings → Primary rays**. Hybrid is the default. Switching keeps your pose, lights and materials, resets accumulation, and starts the same subpixel sample sequence. Both paths write the same material and depth buffers. All subsequent passes are shared.

- **Hybrid** rasterizes the visible triangles. **Ray traced** casts a ray through each internal pixel, intersects the ship's triangles and continues through transparent labels and holes. Both modes use the same back-face culling and clip planes. Expect similar images, with small differences at edges and nearly coincident surfaces.
- For an image comparison, stand still and compare at the same sample count. For a moving comparison at equal pixel counts, set **Moving resolution → Full**. This fixes the dimensions at the viewport budget and disables the navigation target. **Adaptive** remembers separate pixel budgets for each mode.
- The HUD shows the internal dimensions, whole-frame FPS and accumulated samples. If WebGPU timestamp queries are available, the milliseconds beside the mode name measure just the primary GPU pass. This is the median of up to seven recent measurements, sampled every fourth frame. It excludes CPU draw preparation, secondary rays, lighting and post-processing.

## Rendering

- The default navigation target is 60 FPS. The sampler uses the median completion time of eight submitted frames to adjust the moving pixel budget. At most one frame is kept in flight so walking stays smoothly paced without swapchain stalls. The target is best effort and depends on hardware and display refresh rate.
- As soon as the camera changes, the old view's sample history is discarded. After 95 ms without motion, the sampler returns to the display resolution, capped at 2.4 megapixels and 4096 pixels per side. It accumulates a 32-bit floating-point running mean of linear HDR light before bloom and tone mapping. Stationary frames can take longer because they trace additional rays.
- The sample counter reports accumulated camera samples per pixel. Each frame jitters the projection and cycles the secondary ray origin through each 2×2 or 3×3 pixel block. Depth and normal comparisons guide the reconstruction. Moving frames use one reflection ray per 4×4 block and spatial edge smoothing.
- Three.js loads and positions the geometry. WebGPU rasterizes the static spotlight depth maps in both modes. A worker builds a bounding volume hierarchy over the ship's triangles. WGSL traverses it for off-screen reflections, diffuse indirect light and soft contact shadows. The first bounce evaluates the material and local direct lights at the hit point.
- Surface shading combines metallic GGX highlights, triplanar alloy detail, chipped paint, polished panels, instrument glass and emissive displays. Shadowed light shafts, distance haze and multiscale bloom operate in HDR. Instrument graphics stay static so their light can converge. A separate camera-only hierarchy keeps transparent label films out of shadow and reflection rays.

## Scene data

The deck builders, instrument graphics, audio, seven glTF models and packed alloy map come from [Deep Space at 5378614](https://github.com/hulkholden/deepspace/tree/53786142d724cb9f86fecfcf62c6e96575cb3d58). The project keeps these assets in `src/deepspace/`, `public/models/` and `public/textures/`. The [Three.js license](public/THREE-LICENSE.txt) is included in the build.

To add a deck, register its lazy builder in `src/main.js` and add a menu preview in `src/style.css`. Each builder supplies a static mesh root, lamps and navigation data in metres with Y up. See `src/deepspace/world.js` for the shared model and light helpers. For a larger environment, adjust the shared light grid in `src/lighting.js` and `src/shaders/lights.wgsl`. The current grid covers the two ship interiors.
