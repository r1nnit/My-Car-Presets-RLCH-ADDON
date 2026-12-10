My Car Presets - addon for RLC Hub Addon Manager
================================================
Author: r1nnit   Version: 2.9.0   Game: RL Career Hub 0.2.0-beta.38   Career: manager and player careers

- Adds a "Presets" tab (next to Setup) for YOUR OWN car.
- Make up to 8 presets: decal, wheels, rocket boost, antenna, topper, paint finish, accent finish, engine audio,
  trail, goal explosion and player anthem, with a paint for each slot that takes one. Rename, duplicate, delete.
- Equip one (the star). Before each career game, the game's own BakkesMod plugin puts the equipped preset on your
  car with BakkesMod's item mod, and gives you your own car back after. Only you see it.
- During a series the hub's tabs are closed, so the match screen has a "Car preset" list: pick another preset
  there and it's worn from the next game that loads (the car is put on again before each game). Between series,
  use the Presets tab as usual. Only shown with at least two presets. Works alongside Sim the Rest 1.1.4 or later
  (with an older Sim the Rest the list is refused during a match: update it).
- Training drills (player careers) use the equipped preset too, and get it back after the drill restarts the course.
  Known limit: in training the items go on, but the preset's colours may not (drills run in free play).
- Blue team / Orange team: a preset can be different on each team, like in Rocket League. What you set on the
  blue team is also worn on orange, except what you change on the Orange team tab (marked "orange only", with
  "Same as blue" to undo it).
- Colours: a primary and an accent colour for each team, picked from Rocket League's own swatch grids (or left on
  "Your own"). An accent colour needs a primary colour (here, or your own in the item mod). Wearing the club kit
  uses the club's colours instead.
- A slot left on "Your own" keeps what you already drive. The body is the car in your Rocket League garage.
  The hub learns that car when a game loads (a career match or a drill), and the Presets tab updates by itself
  a few seconds later. Changing car in the garage shows up after the next game loads.
- Preview: pictures of everything the preset puts on, with your garage body. They come from RL Garage
  (rocket-league.com), painted when RL Garage has the painted version. Only the pictures a preset shows are
  downloaded (needs internet), then kept on your PC in the app's data folder (car-presets-pictures).
  Turn them off with "Item pictures". About 1 item in 70 has no picture.
- Paints: items that can't be painted (like the Alpha Boost, Gold Rush) show "Can't be painted" instead of a paint
  list, and items that only come in some paints only offer those. This is read from the item's RL Garage page
  (needs internet and "Item pictures" on) and kept for 30 days. If it can't be read, every paint is offered.
- "From a pro": start a preset from a pro's real look. Search any pro (the pros of your career are listed first),
  see their looks and add one as a preset. Two sources: Matiyo's "Pro presets" addon (looks read from replays, most
  used first; its data file is read where it is, not copied or changed, and it does not have to be on in your save)
  and the game's own RLCS car designs (for pros with no replays, like jstn.). Without Matiyo's addon, only the
  game's designs are offered. Looks bring both teams exactly as the pro had them. Only looks from replays have colours: the game's RLCS
  designs (and pros marked "designs only", like jstn.) keep your own colours. A look made for another car keeps
  its decal only on that car.
- Optional: wear your club's colours and decal. You can also turn it off for career matches.
- Bots, the hub's pro presets and the "Pro presets" addon are not touched.
- Needs BakkesMod (with its item mod) like the rest of the hub's in-game features.
- Saved in the career (state.hubPlusData["car-presets"]). Can be added to a running career from the Setup tab.
- Kick Off (new in 2.9, RL Career Hub 0.2.0-beta.38): Kick Off's match menu gets a "My car" tile. Pick "Your garage
  look" or one of your presets for the car you drive in Kick Off games you play (not the ones you watch); it goes on
  the same way as in a career match. Kick Off has no save, so it starts with the presets of the last career you loaded
  with this addon. Change one there (the full editor, From a pro included) and Kick Off gets its own copy: your
  careers are not changed. "Use my last career's presets again" drops that copy. Kept in car-presets-kickoff.json in
  RLC Hub Addon Manager's data folder. RLC Hub Addon Manager runs no addon in Kick Off matches; this addon only puts
  your car on there, nothing else.

Credits: pro looks come from RLCareerProPresets by Matiyo (MIT license, https://github.com/Managone/RLCareerProPresets),
read from the "Pro presets" addon, and RL Career Hub's own pro presets (RLCS car designs). Colour swatches
(colors.json): RLBotGUI by the RLBot Community (MIT license, https://github.com/RLBot/RLBotGUI). Item pictures: RL Garage (rocket-league.com).

Install: put the "car-presets" folder in Documents\RLC Hub Addon Manager\addons, restart RLC Hub Addon Manager,
then turn "My Car Presets" on when you create a new career (or add it to a save from the Setup tab).
Problems are written to addons\_hubplus.log.

Update from an older version: close RLC Hub Addon Manager, delete the old "car-presets" folder in
Documents\RLC Hub Addon Manager\addons, put the new one in its place and start it again. Your presets are saved in
your careers, so nothing is lost. Load one of your careers once: from then on Kick Off's "My car" tile offers its presets.

Changes in 2.9.0
- A "My car" tile in Kick Off: wear one of your presets in Kick Off games you play.
