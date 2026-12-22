# SIMFLATTC

Browser driving simulator. Static files only: upload everything in this folder to the root of the GitHub repository and serve it with GitHub Pages.

## New controls
| Key | Button | What it does |
|---|---|---|
| G | REALISTIC CAM | Gap-cam: a wide 360-style camera on an invisible pole behind the boot, looking forward over the car, with simulated dashcam optics, sensor and video processing |
| F | RAIN | Rain, wet road, spray, water on the lens (looks only: grip is unchanged) |
| H | GFX | Low / Medium / High. Drops by itself if the frame rate stays low, unless you have picked a level |

All other keys are unchanged. From the start, the access road is 60 m to the left; follow it north for the tunnel (500 m) and the perimeter road (1.4 km).

## Files
- `index.html` - game, vehicle physics, cars, HUD
- `world.js` - skies, airfield, scenery, weather, car paint (visual only)
- `realcam.js` - Realistic Cam (reads the vehicle state, never writes it)
- `sky_*.webp`, `asphalt*`, `cracked*`, `wear`, `grass*`, `concrete`, `trees` `.webp` - sky photos and surface textures

Everything sits in one folder on purpose; do not move files into subfolders.

## Adjusting Realistic Cam
Edit `cfg` at the top of `realcam.js`, or change values live in the browser console, for example `RC.cfg.noise = 0.5`.
`hfov` field of view, `tilt` aim, `back` metres behind the car, `up` metres above the roof, `bend` 360-style lens curve, `fringe` colour fringing, `softEdge`, `vignette`, `noise`, `compress`, `sharpen`, `glare`, `blur` motion blur, `rolling` rolling shutter,
`ev` exposure offset, `brighten` / `darken` adaptation times in seconds, `mount` camera movement, `lens` water and dirt. For the strengths, 1 is normal and 0 is off. The pole position is measured from each car's own shape.

## Known limits
- Scenery and tunnel walls are not solid; only the outer boundary wall is (as before).
- Bumps and potholes move the Realistic Cam mount, not the car: the physics road is still perfectly flat.
- Video compression, colour subsampling and rolling shutter are shader approximations.
- Mirror-like wet-road reflections need High; lower levels reflect only the sky.
- Realistic Cam needs WebGL 2.

## Credits and licences
- 2018 BMW M140i by Ddiaz Design, CC BY 4.0: https://sketchfab.com/3d-models/2018-bmw-m140i-24f09cc46773424fb2a3922427f1c37d
- 2018 BMW M6 GT3 by Ddiaz Design, CC BY-NC-SA 4.0: https://sketchfab.com/3d-models/2018-bmw-m6-gt3-783f76d476f8477ab3e63928bc70fc00
- 2014 Alfa Romeo 4C Launch Edition (MY15) by Ddiaz Design, CC BY-NC-SA 4.0: https://sketchfab.com/3d-models/2014-alfa-romeo-4c-launch-edition-my15-b7b7be7d4da74ff6b5a7526f60427b0b
- Porsche 911 RAUH-Welt by autoNgraphic, CC BY 4.0: https://sketchfab.com/3d-models/porsche-911-rauh-welt-free-0e1f5e1c0ddc4c3f88b8484461146a79
- The car files were recompressed (meshopt geometry, WebP textures) and are re-lit in the game; the NC-SA models may not be used commercially.
- Skies, asphalt and concrete: Poly Haven, CC0 (qwantani dawn / sunset / moonrise, autumn_field, kloofendal 38d and 48d partly cloudy, belfast_sunset, overcast_soil; asphalt_pit_lane, asphalt_02, aerial_asphalt_01, concrete_wall_006). Grass: ambientCG Grass004, CC0.
- Tree images rendered with ez-tree by Daniel Greenheck, MIT. three.js r128 and GLTFLoader, MIT. meshoptimizer decoder, MIT.
