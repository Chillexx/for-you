# Frostwood Christmas experience

Open `index.html` in a browser. Keep all files together. The site uses local scripts, CSS and generated pixel art.

## Edit the questions

Open `C:\Users\sufis\OneDrive\Desktop\Christmas\content.js` and find `questions`.

- Change the text inside each `q` string.
- Change answer labels in its `opts` array.
- Move entire `{ q: "...", opts: [...] }` entries to reorder them.
- Copy or delete an entire entry to add or remove a question. Separate entries with commas and keep at least one question and one answer per entry.

## Edit the final Christmas note

In the same `content.js`, change `finalNote.title` and each `finalNote.lines` entry's `txt`.
The existing letter-by-letter title animation and delayed line reveals run automatically.
Each line's `d` is its reveal delay in milliseconds. Its `x` and `y` fields are retained from the original content.
For appearance, edit `C:\Users\sufis\OneDrive\Desktop\Christmas\style.css` and find
`.final-page`, `#final-title`, `.final-char`, and `.whisper`. The current lines use a responsive grid.
Keep the `.show` rules and transition properties to preserve the reveal effects.

## Soundtrack

The supplied ASGORE recording is saved as `soundtrack.mp3` and selected in `content.js`.
It starts silently on the final ice hit and fades in before snowfall begins.
Keep `soundtrack.mp3` beside `index.html`. To replace it, change `soundtrackSrc` in `content.js` to the relative path of your replacement.
If the browser blocks playback, the player retries on the next interaction.
There is no visible sound control.
## Runner controls

Space, W or Up jumps. Hold longer for a higher jump. S or Down slides. Hold Shift or E to boost. A and D adjust pace.
On touch screens, tap the play area to jump and hold the SLIDE or BOOST buttons. Boost recharges after a short delay.
Watch the red warnings for boss attacks. Slide under swipes, jump shockwaves and grabs, and boost away during a close chase.

## Verification

The JavaScript was syntax-checked. Deterministic tests covered jump height and variable jumps, boost and recharge, flat ground and four boss hitboxes.
Simulated desktop and touch input ran both YES and NO paths through all questions, frost clearing, the runner and the finale.
The audio envelope was tested with a mock audio element. Real device playback, visual appearance and tilt still require a browser/device check.
