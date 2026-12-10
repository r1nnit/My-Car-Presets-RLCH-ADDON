# My Car Presets — an RLC Hub Addon Manager addon

By **r1nnit** · for RL Career Hub 0.2.0-beta.38 · manager and player careers · MIT license

Make your own car presets and wear them in your career matches. Adds a **Presets** tab next to Setup.

## Features

- **Up to 8 presets** for your own car: decal, wheels, rocket boost, antenna, topper, paint finish, accent finish,
  engine audio, trail, goal explosion and player anthem, with a paint for every slot that takes one.
- **Equip one** and it goes on your car for every career game, then you get your own car back after. Only you see it.
- **Different on each team**, like in Rocket League: set the blue team, then change only what you want on orange.
- **Colours**: a primary and an accent colour for each team, from Rocket League's own colour grids.
- **★ From a pro**: start a preset from a real pro's look, with both teams and colours as they ran them.
  Search any pro; the pros of your career are listed first.
- **Switch preset during a series**: the match screen has a **Car preset** list; the one you pick is worn from the
  next game that loads. Between series, use the Presets tab as usual. (With Sim the Rest, use 1.1.4 or later.)
- **Only real paints**: items that can't be painted (like the Alpha Boost) show *Can't be painted*, and items that only
  come in some paints only offer those (read from RL Garage, kept for 30 days).
- **Picture preview** of every item in the preset (can be turned off).
- **Kick Off (new in 2.9):** Kick Off's match menu gets a **My car** tile. Pick **Your garage look** or one of your presets
  for the car you drive in Kick Off games you play (not the ones you watch). Kick Off has no save, so it starts with the
  presets of the last career you loaded; change one there and Kick Off gets its own copy (your careers are not changed),
  or go back to your last career's presets with one click.
- Can be added to a running career from the Setup tab.

## Needs

- [RLC Hub Addon Manager](https://github.com/Dizuyte/RLC-Hub-Addon-Manager).
- BakkesMod with its item mod, like the hub's other in-game features.
- For the full pro list with colours: Matiyo's **Pro presets** addon installed (it doesn't have to be on in your save).
  Without it you still get the game's own RLCS pro designs.

## Install

1. Download this repository (green **Code** button > **Download ZIP**) or the latest release.
2. Put the `car-presets` folder in `Documents\RLC Hub Addon Manager\addons`.
3. Restart RLC Hub Addon Manager, then turn **My Car Presets** on when you create a career (or add it from the Setup tab).

Problems are written to `addons\_hubplus.log`.

## Good to know

- Your car body is the one in your Rocket League garage: change it there.
- A slot left on "Your own" keeps what you already have.
- Bots and other addons are not changed.
- Kick Off's presets are kept in `car-presets-kickoff.json` in RLC Hub Addon Manager's data folder, not in a save.
  RLC Hub Addon Manager runs no addon in Kick Off matches; My Car Presets only puts your car on there, nothing else.

## Update from an older version

1. Close RLC Hub Addon Manager.
2. In `Documents\RLC Hub Addon Manager\addons`, delete the old `car-presets` folder.
3. Put the new `car-presets` folder in its place.
4. Start RLC Hub Addon Manager again. Your presets are saved in your careers, so nothing is lost.
5. Load one of your careers once: from then on Kick Off's **My car** tile offers its presets.

## Changes

- **2.9.0**: a **My car** tile in Kick Off (RL Career Hub 0.2.0-beta.38): wear one of your presets in Kick Off games you play.
- **2.8.1**: the Presets tab follows a car change in your garage.

## Credits

- Pro looks: [RLCareerProPresets](https://github.com/Managone/RLCareerProPresets) by Matiyo (MIT), and RL Career Hub's own RLCS car designs.
- Colour swatches: [RLBotGUI](https://github.com/RLBot/RLBotGUI) by the RLBot Community (MIT) — see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Item pictures: [RL Garage](https://rocket-league.com).

Rocket League and its items belong to Psyonix / Epic Games. This is a free, unofficial fan addon.
