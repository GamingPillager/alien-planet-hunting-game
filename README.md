# Xeno-Reserve: Call of the Canopy

A first-person 3D alien-planet hunting simulation built with **Next.js, React, TypeScript, Tailwind CSS, and Three.js**, inspired by *theHunter: Call of the Wild* and the bioluminescent world of Pandora.

## Features
- **5 Alien Wildlife Species & Predator-Prey Ecology**:
  - **Bioluminescent Void-Hare** (*Lepus Lumina*) — Prey
  - **Tusked Gloom-Boar** (*Sus Tenebris*) — Prey
  - **Canopy Spore-Walker** (*Alces Astra*) — Prey
  - **Rime-Prowler** (*Panthera Nebulae*) — Predator
  - **Crested Mire-Drake** (*Varanus Ignis*) — Predator
- **Dynamic Life Cycle & Need Zones**: Animals rotate through **Sleep, Drink, Eat, and Rest** across custom-textured habitat zones and react to sight, sound, and downwind scent.
- **Anatomical Vitals & Ballistics**: Hit **Brain, Heart, Lungs, Spine, or Flesh** for realistic hemorrhage rates and trophy scores (`Bronze` to `Diamond`).
- **Track Inspection & Mini-map Pinning**: Inspect tracks (`E`) and pin/focus trails (`F`) to keep them persistent on your Mini-map until you harvest the trophy.
- **Stealth, Stances, Bushes & Tree Stands**: Stand, Crouch (`C`), Prone (`Z`/`X`), hide inside swaying translucent flora & bulbous tendril bushes, deploy portable Tree Stands (`E` / `G`), and unlock stealth perks (`P`).
- **Weapons, Shop & Expedition Camp**: Viper-7 Bolt Rifle, Solstice Compound Bow, Krell-45 Lever Carbine, Obsidian .440 Field Revolver, and Recon Binoculars (`B` Shop, `I` Inventory, `R` at Camp to skip time of day).
- **PS2–PS3 Light Dithering & Display Settings**: Built-in Bayer 4x4 dithering pass, cosmic nebula skybox, dynamic day/night cycle, rain/mist weather, and a Settings menu (`O`) for resolution scale, mouse sensitivity, and fullscreen toggle.

## Controls
- `WASD` Move / Swim • `Shift` Sprint • `Space` Jump / Swim Up
- `C` Crouch • `Z` / `X` Prone
- `LMB` Fire • `RMB` Aim / Scope / Spot
- `1–4` Weapons • `5` / `V` Binoculars • `H` Holster
- `Q` Swap Ammo • `T` Reload
- `E` Inspect Track / Harvest / Mount Tree Stand • `F` Pin Track • `G` Pack Stand
- `I` Inventory • `B` Shop • `P` Perks • `O` Settings • `R` Rest at Outpost Camp

## Getting Started
```bash
npm install
npm run dev
```

## Build (Static Export)
```bash
npm run build
```

## Share With Friends (GitHub Pages — Free & Permanent)
This repo includes a GitHub Actions workflow (`.github/workflows/deploy.yml`) that builds and hosts the game automatically:
1. Publish/push the repository to GitHub (`main` branch).
2. On GitHub.com, open your repository → **Settings** → **Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Your playable link will be live at `https://GamingPillager.github.io/alien-planet-hunting-game/`.
