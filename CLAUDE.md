# CLAUDE.md

Keep this file current. When the workflow, the structure or a standing preference changes, update it in the same change.

## Workflow

- The app is served by GitHub Pages from `main`. Finish changes in the session and merge them to `main` right away, so the app updates. No pull request is needed.
- Before merging something larger, save the current `main` as a backup branch named `backup/main-YYYY-MM-DD`.
- Check changes in a phone-width browser (390 px) with Playwright before merging.
- Talk to Simon in Swedish. The app's text is Swedish.

## Structure

- `build/kokslaget.html` is the source of the app. Edit this, not `index.html`.
- `build/recipes-data/batch-*.json` are the recipes as imported from Notion.
- `build/build-recipes.js` applies corrections and writes `index.html` and `recipes-data.js`. Run `node build/build-recipes.js` after changing `kokslaget.html` or the recipe data, and commit the rebuilt files with the change.
- A recipe can have `image` in the batch files ({url, source, site}): a photo of the dish from its source page, shown at the bottom of the recipe with "Bild: site" linking to the source. Only add one when the page is clearly that recipe and the photo shows the dish, and let Simon approve it first. The same image sits at the bottom of the Notion page.
- `kok/index.html` is a separate page: a simplified 3D model of the kitchen (three.js from jsDelivr). Its yellow KÖKET tile under FEAST on the start page is hidden for now (`hidden` on `.tile-kok`); the page still works at `kok/`. The room is laid out from Simon's LiDAR scan (Nov 2026): the kitchen runs 485 cm along one wall from near the balcony to the low wall under the sloping ceiling (units are drawn at the photo widths and squeezed to that length); the sofa stands with its back to the low wall facing the balcony; the two carts (wooden cart partly behind the sofa's end, white cart with the Rofco oven, pressure cooker and Ankarsrum in the corner) are past the sofa's end, with the doorway to the hall beside them; TV and sideboard on the wall opposite the kitchen; dining table by the balcony. The measurements and the scan-to-model mapping are in the comment above `ROOM`. Centimetres are precise enough; Simon does not need millimetres. The furniture outside the kitchen and carts is drawn only for orientation. Walls and sloping ceilings between the camera and the room are hidden, as in a doll's house. The chips Köket, Vagnarna and Översikt move the camera. Tapping a drawer, door or surface opens it and lists what is stored there. "Nu" is where things are today, "Plan" where they should go, and "Flyttlista" lists the moves. The zones and the starting items, read from Simon's photos, are at the top of the file. Changes are saved in the browser (localStorage), and "Kopiera data" copies them as JSON to paste into the chat.
- `files/` holds files a recipe links to, such as a printed PDF. In recipe text `[[files/name.pdf|Text]]` becomes a link in the app; in Notion link to `https://simonjsv98.github.io/recipes/files/name.pdf`. A PDF link opens inside the app (`openPdf`, pdf.js from jsDelivr) with ✕ at the top left, because the home-screen app has no back button; if pdf.js cannot load, it offers to open the file in the browser.
- A note whose lines read `Lördag 10:00 · Deg — full text` (day optional, ` · ` and ` — ` exact) opens from a button under the plan (in a sheet): a timeline with short titles, followed by the full schedule. The space between two times grows with the time between them (square root, capped) and gaps of 45 min or more show their length. Write schedules that way in Notion too.
- A note headed `Skärschema – Namn` opens from a button under "Skärscheman" (below the schedules), in a sheet. A line that is only `[[files/name.svg|Alt text]]` (svg, png or jpg) is drawn as an image; the other lines follow as text. Keep cutting diagrams as self-contained SVGs in `files/` with their own white background and fixed colors, so they read in light and dark mode. In Notion the same section links to the file.
- The Tid/Planering line (`10 min (blanda) + 20 min (grädda)\nTotal: ca 30 min`, or a list of `– gör så, 10 min` lines with optional day headings) is drawn as a timeline (`planHtml`), with more space after longer steps. Keep every step to one line at 390 px: about 30 characters of description, and short durations ("30–90 min", "30+ min"). Totals stay short too.
- Croissant schedules must respect the recipe's limits (Claire Saffitz, NYT Cooking): the dough rises 45–60 min and then chills at least 4 h, at most 12 h; each fold rests in the fridge; the finished slab rests at least 2 h; proofing is 2,5–3 h at 21–24 °C.
- A recipe has a scrubber in the right gutter (`setupScrub`): one mark per part of the recipe (top, plan, headings, ingredient groups, method parts, each step, notes, photo). Dragging snaps from mark to mark and scrolls that part to the top, with a label beside the thumb; it moves by content, not by distance. It is hidden on recipes with fewer than four marks.
- Variants: a line in a recipe (ingredient, step or note line) that starts with a tag in square brackets, such as `[Färsk jäst]`, belongs only to that variant; untagged lines belong to all. A recipe with such lines gets a switch under the title (`variantNames`, `applyVariant`) that shows the tags in the order they first appear, the first as the default; the tag is never shown and the choice is remembered per recipe. `[Base]` and `[Expand]` are a special pair: a recipe that only uses them gets "Base | Expand" with Expand as the default, even with only `[Expand]` lines (no recipe uses the pair now). Fransk vaniljglass uses `[Original]`, `[Xanthan]` and `[LAB1]` (dextrose, locust bean gum and xanthan; LAB is Simon's name for his molecular-gastronomy experiments). Croissant uses `[Torrjäst]` and `[Färsk jäst]`. Lines in the Tid/Planering text can be tagged too (in the batch files the tag goes before the `– `, and each variant can have its own `Total:` line); the list rows show the total of the chosen variant. Julskinka sous vide uses `[1,5 kg]`, `[2 kg]`, `[2,5 kg]` and `[3 kg]` for its times. Suyuk uses `[Tryckkokare]` and `[Kastrull]`, Miyeok-muchim `[Sötsyrlig]` and `[Stark]`. In Notion, write the tag first on the line; a step that differs between variants is a numbered step with one tagged sub-bullet per variant, while in the batch files it is one tagged step per variant (each with the step's full text). Tags go first in the ingredient name (after the amount split) in the batch files. Keep tags under 25 characters.
- `units.js` (the units panel behind the thermometer) and `extras.js` (portion factor, fold-out ingredients under each method step, shopping list, "Senast" with the last opened recipes and "Nytt" with the four newest; Notion page ids grow with creation time, so the highest ids are the newest) are edited directly.
- COOK and BAKE start with "Alla": every recipe in that part, A to Ö, each row showing where it lives and its total time. It is built from `TREE` when the app loads, so new recipes appear there by themselves. Its rows are `[title, id, "all"]`: they open the recipe in its own place and are left out of counts, search and `findTrail`.
- In the lists, regions and recipes show their Notion emoji in front of the name. A recipe's emoji is stored as `icon` in the batch files; a region's as `icon` on its node in `TREE`. Each recipe row also shows the total time from its Tid/Planering line (`metaFor`), when there is one.
- A recipe can have a `subtitle` in the batch files: a short description of the dish, like the line under a heading in a cookbook ("Kokt fläsk med aromatisk buljong"). In the region lists it is shown in gray under the name, with the time on the line below (not in "Alla"). In Notion it is an italic line at the top of the page, above the gray callout. Only the Korea recipes have one so far; Simon wants to start there and take the rest later.

## Notion

The recipes come from the Notion pages COOK (`251e56f59722801b91d3f2726f9e4031`) and BAKE (`256e56f59722808b972bd9310334a824`). Each recipe's `id` in `recipes-data.js` is its Notion page id. Only COOK, BAKE and FEAST (`40be56f5972281afb7a3fec5e581c09f`) are synced; the PLANNING page under COOK (Recipe Bank, Inköpslista and so on) stays in Notion and is not part of the app. The Diary page under PLANNING is off limits: never read, search, edit or sync it, unless Simon asks for it in that moment.

FEAST holds one page per holiday meal (for example Allahelgonamiddag) with links to recipes that live under COOK or BAKE. A recipe is never moved there. In the app tree such a link is `[title, id, "link"]`: it shows as "Länk till COOK › USA › Proteins", opening it keeps the recipe in its own place, and the recipe shows "Ingår i Allahelgonamiddag".

Notion is the source of truth for how the text is written. Formatting fixes are made in Notion, and in the batch files to match, not in the build script:
- A space between number and unit: `800 g`, `3 msk`, `0,5 L`, `2 h`, `40 s`, `1 pk`, `180 °C`.
- Fractions as decimals with a comma: `0,5`, `1,5`, `0,25`, `0,33`. Scores such as `8/10` stay.
- No estimated time tacked onto a method step ("Vispa smör och socker, cirka 10 minuter."). It reads as how long to do the action. Estimates for planning belong in the Tid/Planering line. A time stays in a step only when it is how long the action itself takes ("Grädda cirka 15 minuter", "Låt sjuda cirka 2 timmar"). Waiting and process times also stay ("Låt svalna cirka 10 minuter", "bryn köttet i omgångar, cirka 20 minuter", "ta fram ägg ur kylen i god tid, cirka 30 minuter"). Simon has approved this judgement.

## Converting recipes

- Amounts in grams first, with the source's own unit in parentheses: `140 g majsmjöl (1 cup)`, `6 g salt (1 tsp)`. Never convert cups to dl.
- Fractions become decimals there too: `0,25 cup`, `0,67 cup`.
- Temperatures in °C and sizes in cm.
- New recipes go into Notion first (under COOK or BAKE, usually in WIP), then into the batch data and the app.
- When writing a recipe of my own (not converting one source), read a few good recipes for the dish first for inspiration. Keep it simple: leave out ingredients and steps that are not critical, but keep everything that matters to the result.

## Core temperatures in `units.js`

- Use Swedish or European sources only, no American ones.
- Prefer people who know good food (chefs, fishmongers, pitmasters) alongside Livsmedelsverket.
- Every number needs a source. The last field of each row in `CORE` names its sources; the keys are listed in the comment above it.
