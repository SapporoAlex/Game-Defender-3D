# Defender: Hold the Line

A 3D squad-defence game (Three.js) — lead your soldiers, mine the approaches, and hold the line across 4 levels (field, mud, a night raid, snow). Use an APC, tank and drones as you progress. Pick any level you've unlocked from the level select (progress is saved in your browser). Keyboard + mouse or Xbox controller.

**Play:** `https://<your-username>.github.io/<repo-name>/`

**Install:** in Chrome or Edge, choose **Install Game** in the main menu (or the install icon in the address bar) to add it as an app; it also works offline after the first visit. On iPhone/iPad use Share → Add to Home Screen.

## Controls
WASD move · Shift sprint · Mouse aim/fire · RMB aim · R reload · 1/2/3/4 rifle/pistol/shovel/javelin (aim with RMB, hold the laser on a target until it locks, fire; 1 missile, refill at a crate) · V shovel · G grenade · T mine · E crate/vehicle · RMB in the APC = gunner sight · Z/X/C squad orders (Z = advance: the squad follows you in a loose formation) · Q strike drone · F bomber · N start wave early · B vision: normal / night vision / thermal (night level) · H view · P pause.
Mouse sensitivity, controller look speed and invert Y are under Controls & Settings in the menu (saved in the browser).

Xbox: LS move, RS aim, RT fire, LT aim, A use, B shovel, X reload, Y swap, LB mine, RB grenade, D-pad ↑ strike / ↓ start wave / ← orders, Back bomber, D-pad → vision mode, Start pause.

## Level 5 — Road
Overcast grassland with a curved asphalt road, four burnt-out cars, a shallow stream 3 m below a light-grey concrete bridge (banks are walkable), woods with wide paths at the far end, and ruined buildings in the meadows. Enemy tanks drive the road over the bridge, then move freely. Snipers, infantry and FPV drones in six waves; the final wave brings all three boss tanks. Mines now hit armour as hard as a javelin.

## Destruction
Sandbags, crates and ruined walls can be shot up, blown up (grenades, shells, rockets) or driven through by the APC and tanks; tanks also flatten trees.

## Model viewers
Silent, standalone pages for inspecting the procedural models (open them from the same local server or GitHub Pages):
`soldier-viewer.html` (soldiers: animations, weapons, faces, gear) · `vehicle-viewer.html` (APC, tank, enemy tanks, bosses) · `prop-viewer.html` (drones, trees, rocks, sandbags, camp, flag, wrecks, ruins).
The models are built in code (`soldier-rig.js`, `vehicle-rig.js`, `prop-rig.js`); add `?mute=1` to the game URL to disable all audio.

## Run locally
```
python3 -m http.server 8000
```
then open http://localhost:8000

## Deploy on GitHub Pages
Push this folder as a repo, then Settings → Pages → Deploy from branch → `main` / root.

