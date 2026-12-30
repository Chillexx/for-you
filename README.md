# Frostwood Christmas

Open `index.html` in a modern browser. Keep the files together. No build step is required.

Break the ice, answer the questions, clear the frost and complete the 210-second chase to reveal the letter. The reveal can be skipped. Reloading generates a new route. Retries retain the route.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Jump | Space, W or Up | Tap the scene |
| Slide | S or Down | Hold SLIDE |
| Dash | Shift or E | Tap DASH |
| Adjust pace | A / D or Left / Right | Automatic |

Hold jump for extra height. Dash briefly protects against damage and recharges in 1.6 seconds.

## Chase

The first monster pursues throughout the run. The lantern joins around 30% and the wraith enters from the right around 75%. The wraith stays at a fixed screen position with a small vertical hover and flickers before firing horizontal beams. At 87.5%, it starts four slower right-to-left dashes. Each crossing exits fully off the left edge. The wait between launches varies from 2 to 4 seconds, including the final 0.8-second warning. Waits are bounded by the remaining runway so the sequence finishes before the gate. It returns to the edge of the screen between dashes and stays inside the level boundary. The director observes movement and schedules telegraphed attacks around terrain and other threats.

## Project

- `world-art.js` paints the normal landscape.
- `chase-art.js` draws the chase scenery and effects.
- `game.js` handles movement, collision, rendering and input.
- `monsters.js` draws creature sprites.
- `survival.js` generates routes and schedules encounters.
- `script.js` handles the opening, questions, frost and letter.
- `audio.js` handles sound effects, ambience and soundtrack playback.
- `content.js` holds the questions, letter and soundtrack settings.
- `style.css`, `survival.css` and `ui-polish.css` style the interface.

The included soundtrack is preserved. Browser audio playback requires interaction.

## Checks

Run these commands from this folder with Node installed.

```
node tests/simulation-test.cjs
node tests/full-chase-test.cjs
node tests/render-test.cjs
node tests/chase-refinements-test.cjs
```

The checks cover seeded routes, attack collisions, movement, integrated chase simulations and canvas drawing at multiple viewport sizes. The chase test reports unassisted bot wins and uses damage-assisted runs for full-route coverage when the bot loses. Automated checks do not replace playtesting on physical touch devices.

The chase refinement test checks beam alignment, projectile paths, moving hazards and monster entrance spacing. Late-chase attacks use a sampled route check based on predicted movement. The check cannot guarantee every possible player input.

The lantern floats above the stalker and has no legs. Its long dash has a subtle white pulse during preparation, with no beam or dash line. Spike, fireball and beam preparations also pulse. Escape or PAUSE freezes the chase. Switching away pauses automatically. Reduced-motion preferences disable the pulsing effect. The wraith horizontal beam follows its current position.

The first 5% has longer gaps between attacks. Stalker and lantern dashes have longer windups and travel times, with their targets locked shortly before release.
