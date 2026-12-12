# Defender: Hold the Line

A 3D squad-defence game (Three.js) — lead your soldiers, mine the approaches, and hold the line across 4 levels (field, mud, a night raid, snow). Use an APC, tank and drones as you progress. Pick any level you've unlocked from the level select (progress is saved in your browser). Keyboard + mouse or Xbox controller.

**Play:** `https://<your-username>.github.io/<repo-name>/`

**Install:** in Chrome or Edge, choose **Install Game** in the main menu (or the install icon in the address bar) to add it as an app; it also works offline after the first visit. On iPhone/iPad use Share → Add to Home Screen.

## Controls
WASD move · Shift sprint · Mouse aim/fire · RMB aim · R reload · 1/2/3/4 rifle/pistol/shovel/javelin (aim with RMB, hold the laser on a target until it locks, fire; 1 missile, refill at a crate) · V shovel · G grenade · T mine · E crate/vehicle · RMB in the APC = gunner sight · Z/X/C squad orders · Q strike drone · F bomber · N start wave early · B vision: normal / night vision / thermal (night level) · H view · P pause.
Mouse sensitivity, controller look speed and invert Y are under Controls & Settings in the menu (saved in the browser).

Xbox: LS move, RS aim, RT fire, LT aim, A use, B shovel, X reload, Y swap, LB mine, RB grenade, D-pad ↑ strike / ↓ start wave / ← orders, Back bomber, D-pad → vision mode, Start pause.

## Run locally
```
python3 -m http.server 8000
```
then open http://localhost:8000

## Deploy on GitHub Pages
Push this folder as a repo, then Settings → Pages → Deploy from branch → `main` / root.

