# Attribution & Media Licensing

Exercise demos come from openly licensed sources. The moving ones (`media/`) are
bundled with the app; photos, older drawings and GIFs are loaded at runtime from
their source. The credit for each is shown under it in the app.

## Animated demos: Open Exercises Dataset (CC BY 4.0)

The drawn animations in `media/loops/` are from the
[Open Exercises Dataset](https://github.com/laurentwu/open-exercises-dataset) by
**Laurent Wu**, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
(commit `02e4fd1a676455a4a7624d8d2d96cb8e2fd59e70`).

- **Changes:** converted from GIF to small silent H.264 video.
- **Credit shown in-app:** under each animation, linked to the source.
- Which exercise uses which file is reviewed by hand in `tools/data/loops.json`;
  exercises that show the closest movement, with a note, are in `tools/data/near.json`;
  generator `tools/build-media.mjs` → `src/data/exercise-media.js`.

## Filmed demos: wger (CC BY-SA 4.0)

The clips in `media/clips/` are from [wger](https://wger.de), licensed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The author of
each is in `tools/data/clips.json`.

- **Changes:** trimmed to a loop of a few seconds, sound removed, resized and
  re-encoded. The edited clips stay under CC BY-SA 4.0.
- **Credit shown in-app:** under each clip: author, licence, and a link to the
  exercise's page on wger.de.

## Animated exercise illustrations — workout-guide (CC BY-SA 4.0)

Animated exercise illustrations are provided by
[workout-guide](https://github.com/bryllim/workout-guide) by **Bryl Lim**, whose
pose artwork derives from **[Everkinetic](https://github.com/everkinetic/data)**.

- **Licence:** [Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/)
- **Use:** the app hotlinks the frame SVGs at runtime (`raw.githubusercontent.com/bryllim/workout-guide/...`); the assets are **not** modified or vendored here.
- **Credit shown in-app:** "© Bryl Lim / Everkinetic · CC BY-SA 4.0" beneath each animation, linking to the source.
- Generated map: `tools/import-workout-guide.mjs` → `src/data/exercise-anim.js` (URLs only).

### Exercise metadata & net-new entries

The same generator also derives **157 net-new strength exercises** from
workout-guide's structured metadata (equipment, primary/secondary muscles,
exercise type) — movements not previously in our library, each carrying one of the
CC BY-SA 4.0 animations above. Generated data: `src/data/exercises-wg.js`
(`WG_EXERCISES`). This metadata is likewise **CC BY-SA 4.0** (© Bryl Lim /
Everkinetic); stretches and cardio entries are excluded from the strength library.

### Exercise metadata — equipment, stretch and force tags

The **Stations** page needs to know which specific piece of kit a movement uses —
a Smith machine, a preacher bench, a leg press — where our own model records only
the coarse bucket (`machine`). `tools/import-exercise-meta.mjs` derives those tags from
free-exercise-db's `equipment` field (**Unlicense / public domain**) and
workout-guide's `equipment` field (**CC BY-SA 4.0**, © Bryl Lim / Everkinetic,
credited above), plus exercise names that state the kit outright. Generated data:
`src/data/exercise-meta.js` (`EX_EQUIP`). The same generator recovers which
exercises the sources classify as **stretches** (`EX_STRETCH`) and their
**push / pull / static** force (`EX_FORCE`) from free-exercise-db (public
domain), and adds **10 animated workout-guide stretches** the strength importer
had skipped (`WG_STRETCHES`, `WG_STRETCH_ANIM` — **CC BY-SA 4.0**, © Bryl Lim /
Everkinetic, credited above; animations hotlinked, never vendored).

## Exercises from wger (CC BY-SA 4.0)

**22 exercises** come from [wger](https://wger.de), an open-source fitness project
whose exercise data and images are licensed per record. Every entry imported here
is **CC BY-SA 4.0** (text and image alike); records under ODbL are refused, as
their share-alike terms would attach to the whole derived dataset.

- **Credit shown in-app:** under each image in the exercise detail — the image
  author, the licence (linked) and a link to the exercise's page on wger.de, which
  carries the full authorship history. Where wger gives no author, or the author
  field is an email address, the credit reads "wger.de contributors".
- **Use:** images are hotlinked from `wger.de/media/…` at runtime and are **not**
  copied into this repository. Exercise names and step text are reduced to plain
  text at generation time.
- **Our own text is ours:** two entries (Pigeon Stretch, Tuck Planche) had no usable
  instructions in wger; their steps were written for Fitness Forge and are marked
  `cuesBy: 'Fitness Forge'`. The project's code stays MIT; no wger code (AGPL) is used.
- Generator `tools/import-wger.mjs` (explicit reviewed allowlist) → `src/data/exercises-wger.js`.

## Anatomical body model — react-muscle-highlighter (MIT)

The front/back muscle figures on the **Body Map** and the Analytics muscle map use
the anatomical muscle paths and body outline from
[react-muscle-highlighter](https://github.com/soroojshehryar/react-muscle-highlighter)
(**MIT**, © 2024 My Muscle Contributors), remapped onto our own muscle-group ids
and re-rendered with our own tokens and colours. No code from that project is
used — only the model geometry. Generator: `tools/import-body-model.mjs`;
generated data: `src/data/body-model.js`.

```
MIT License — Copyright (c) 2024 My Muscle Contributors
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Static exercise images — free-exercise-db (public domain)

Still-image previews come from
[free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense / public
domain), hotlinked at runtime. Generator: `tools/import-free-exercise-db.mjs`.

## Animated GIFs — hasaneyldrm/exercises-dataset

Some exercises reference GIFs from
[hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset)
(© Gym Visual), hotlinked at runtime and never redistributed here; the required
"© Gym Visual" credit is shown in-app. These are used only where no openly
licensed animation is available.

## Video tutorials — YouTube

Exercise tutorials are **embedded from YouTube** via `youtube-nocookie.com`; the
app stores only the 11-character video id and never rehosts, downloads or
re-encodes a video. Each embed also carries a plain link out to the video on
YouTube, so a clip whose owner has disabled embedding is still reachable.

Ids come from two places:

* hand-curated ids in `src/data/exercises.js`, and
* `src/data/exercise-videos.js`, generated by `tools/resolve-youtube.mjs` from
  YouTube's **public search results page** (no API key, no quota) and accepted
  only when the video title matches the movement and does not contradict its
  equipment.

Both sets are re-checked by `tools/verify-videos.mjs` against YouTube's public
oEmbed endpoint; ids that 404 or point at the wrong equipment are cleared, and
that exercise falls back to a "Watch a tutorial" search link. Video ids are
facts about public URLs, not creative content — no licence is claimed over them,
and playback happens on YouTube's own player under YouTube's terms.

## Typeface: Archivo (SIL OFL 1.1)

[Archivo](https://github.com/Omnibus-Type/Archivo), © 2020 The Archivo Project
Authors, SIL Open Font License 1.1. The latin variable file (weight and width)
is bundled unmodified as `src/vendor/archivo.woff2`, from
`@fontsource-variable/archivo` 5.3.1; the licence is in
`src/vendor/archivo-OFL.txt`.

## Icons — Lucide (ISC)

The interface icons are from [Lucide](https://lucide.dev) (lucide-static 1.91.0),
ISC License, © Lucide Icons and Contributors. Only the icons the app uses are
copied, as path data, into `src/data/icons.js` by `tools/import-icons.mjs`;
nothing is loaded from a CDN. The badge medals in `media/medals/` are rendered
from these icons with Blender (`tools/medals/`) and are part of this project (MIT).

> Permission to use, copy, modify, and/or distribute this software for any
> purpose with or without fee is hereby granted, provided that the above
> copyright notice and this permission notice appear in all copies.
>
> THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
> WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
> MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
> ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
> WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
> ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
> OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

## Food data — USDA FoodData Central

`src/data/foods.js` is made by `tools/build-foods.mjs` from
[FoodData Central](https://fdc.nal.usda.gov/), U.S. Department of Agriculture,
Agricultural Research Service: the Food and Nutrient Database for Dietary Studies
2021-2023 and, for raw and dry foods, SR Legacy. The data are in the public domain,
published under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
Names were shortened and put in everyday words; no number was changed beyond
rounding. The source is named under the list in the app.

## Map tiles — OpenStreetMap

Route maps in the Activity Tracker are drawn on raster tiles from
`https://tile.openstreetmap.org`, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
(map data under the Open Database License). The attribution is shown on every
map, bottom-right, as the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/)
asks. The map is opt-in. Tiles are fetched only for the area in view and are
never prefetched or cached for offline use: the service worker deliberately
ignores the tile host. Routes are drawn by the app itself, as SVG, and are
never sent anywhere.

## Feature inspiration — openGym (AGPL-3.0)

Several features were **inspired by** the AGPL-3.0 project
[openGym](https://gitea.com/DuarteSantos/openGym) and reimplemented from scratch
(clean-room). **No openGym source code was copied**, so Fitness Forge remains under
its own licence.
