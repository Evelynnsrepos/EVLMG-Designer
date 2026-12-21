# Project file format

What is inside an EVLMG Designer project folder, for programmers who want to read or write it with their own tools, and for anyone changing the app. The TypeScript types named below are the source of truth; this page says where they are and which rules keep old files, shared projects and the mobile app working.

## Folder layout

| Path | What it holds | Type |
| --- | --- | --- |
| `project.json` | Name, enabled tools, the list of documents, sidebar, theme, jumps | `ProjectMeta` in [`core/model/project.ts`](../src/core/model/project.ts) |
| `entities/items.json`, `characters.json`, `towns.json`, `enemies.json` | The four entry lists | `Item`, `Character`, `Town`, `Enemy` in [`core/model/entities.ts`](../src/core/model/entities.ts) |
| `entities/categories.json` | Custom categories shared by the entry lists | `Category` in the same file |
| `components/<tool>/<document id>.json` | One document of a tool | see the table below |
| `assets/images/<uuid>.<ext>`, `assets/audio/<uuid>.<ext>` | Pictures and sounds, referenced by that path from any document | `AssetPath` |
| `collab/state.bin` | Shared projects only: the Yjs state ([COLLABORATION.md](COLLABORATION.md)) | |
| `.backups/` | Automatic backups | |

Every JSON file is wrapped as `{ "schemaVersion": 1, "data": … }` (`Versioned<T>`). Read `data`; refuse a `schemaVersion` higher than the one you know.

## Documents

A tool with **many** documents lists each one in `project.json` → `documents` (`{ id, type, title }`) and stores it at `components/<tool>/<id>.json`. A tool with **one** document stores it at `components/<tool>/<tool>.json`, with these exceptions: Asset Pool uses `pool`, the Wiki keeps `index` plus one file per article, the quest and dialogue flags live at `components/quests/flags.json`, and the four entry lists (Item, Character, Town, Enemy List) keep their data in `entities/`, not in `components/`.

Ids are random strings (`newId()` in [`core/model/ids.ts`](../src/core/model/ids.ts)) and never change, also when something is renamed. Link to things by id, never by name.

| Tool | Type | Documents | Shape defined in |
| --- | --- | --- | --- |
| Timeline | `timeline` | many | [`components/timeline/model.ts`](../src/components/timeline/model.ts) |
| Wiki | `wiki` | one | [`components/wiki/model.ts`](../src/components/wiki/model.ts) |
| Damage Calculator | `damage-calculator` | many | [`components/damage-calculator/logic.ts`](../src/components/damage-calculator/logic.ts) |
| Item List | `item-list` | one | [`components/item-list/View.tsx`](../src/components/item-list/View.tsx) |
| Story Branch Writer | `story-writer` | many | [`components/story-writer/model.ts`](../src/components/story-writer/model.ts) |
| Writer | `writer` | many | [`components/writer/View.tsx`](../src/components/writer/View.tsx) |
| Moodboard | `moodboard` | many | [`components/moodboard/View.tsx`](../src/components/moodboard/View.tsx) |
| Brainstorm Board | `brainstorm` | many | [`components/brainstorm/model.ts`](../src/components/brainstorm/model.ts) |
| Level Calculator | `level-calculator` | many | [`components/level-calculator/View.tsx`](../src/components/level-calculator/View.tsx) |
| Resource Calculator | `resource-calculator` | many | [`components/resource-calculator/logic.ts`](../src/components/resource-calculator/logic.ts) |
| Map Creator | `map` | many | [`components/map/model.ts`](../src/components/map/model.ts) |
| Character List | `character-list` | one | [`components/character-list/View.tsx`](../src/components/character-list/View.tsx) |
| Town List | `town-list` | one | [`components/town-list/View.tsx`](../src/components/town-list/View.tsx) |
| Enemy List | `enemy-list` | one | [`components/enemy-list/View.tsx`](../src/components/enemy-list/View.tsx) |
| Cosmos Creator | `cosmos` | many | [`components/cosmos/model.ts`](../src/components/cosmos/model.ts) |
| Draw | `sketch` | many | [`components/sketch/View.tsx`](../src/components/sketch/View.tsx) |
| Design Language | `design-language` | many | [`components/design-language/View.tsx`](../src/components/design-language/View.tsx) |
| Asset Pool | `asset-pool` | one | [`components/asset-pool/model.ts`](../src/components/asset-pool/model.ts) |
| Wave Planner | `wave-planner` | many | [`components/wave-planner/logic.ts`](../src/components/wave-planner/logic.ts) |
| Quest Designer | `quests` | one | [`components/quests/model.ts`](../src/components/quests/model.ts) |
| Dialogue Editor | `dialogue` | many | [`components/dialogue/model.ts`](../src/components/dialogue/model.ts) |
| Gacha & Loot Simulator | `gacha` | many | [`components/gacha/logic.ts`](../src/components/gacha/logic.ts) |
| Reviews | `reviews` | one | [`components/reviews/View.tsx`](../src/components/reviews/View.tsx) |
| Spreadsheet | `spreadsheet` | many | [`components/spreadsheet/model.ts`](../src/components/spreadsheet/model.ts) |
| Writing Principles | `principles` | one | [`components/principles/model.ts`](../src/components/principles/model.ts) |
| Gameplay Loop | `gameplay-loop` | many | [`components/gameplay-loop/model.ts`](../src/components/gameplay-loop/model.ts) |
| Skill Tree | `skill-tree` | many | [`components/skill-tree/model.ts`](../src/components/skill-tree/model.ts) |
| Abilities & Spells | `abilities` | one | [`components/abilities/model.ts`](../src/components/abilities/model.ts) |
| Crafting & Recipes | `crafting` | one | [`components/crafting/model.ts`](../src/components/crafting/model.ts) |
| Factions | `factions` | one | [`components/factions/model.ts`](../src/components/factions/model.ts) |
| Family Tree | `family-tree` | one | [`components/family-tree/model.ts`](../src/components/family-tree/model.ts) |
| Level Layout | `level-layout` | many | [`components/level-layout/model.ts`](../src/components/level-layout/model.ts) |
| Achievements | `achievements` | one | [`components/achievements/model.ts`](../src/components/achievements/model.ts) |
| Names & Languages | `names` | many | [`components/names/model.ts`](../src/components/names/model.ts) |
| Calendar & Eras | `calendar` | one | [`components/calendar/View.tsx`](../src/components/calendar/View.tsx) |
| Economy Simulator | `economy` | many | [`components/economy/model.ts`](../src/components/economy/model.ts) |
| Combat Simulator | `combat` | many | [`components/combat/model.ts`](../src/components/combat/model.ts) |
| Balance Dashboard | `balance` | one | [`components/balance/model.ts`](../src/components/balance/model.ts) |
| Vision & Pillars | `vision` | one | [`components/vision/View.tsx`](../src/components/vision/View.tsx) |
| Scope Planner | `scope` | one | [`components/scope/model.ts`](../src/components/scope/model.ts) |
| Task Board | `tasks` | one | [`components/tasks/View.tsx`](../src/components/tasks/View.tsx) |
| History | `history` | one | [`components/history/View.tsx`](../src/components/history/View.tsx) |
| Playtests | `playtests` | one | [`components/playtests/model.ts`](../src/components/playtests/model.ts) |
| Pacing Graph | `pacing` | many | [`components/pacing/model.ts`](../src/components/pacing/model.ts) |
| Pitch Deck | `pitch` | many | [`components/pitch/View.tsx`](../src/components/pitch/View.tsx) |
| Localization | `localization` | one | [`components/localization/model.ts`](../src/components/localization/model.ts) |
| Storyboard | `storyboard` | many | [`components/storyboard/View.tsx`](../src/components/storyboard/View.tsx) |
| UI Flow | `ui-flow` | many | [`components/ui-flow/View.tsx`](../src/components/ui-flow/View.tsx) |
| Ask Your Project | `ask` | one | [`components/ask/View.tsx`](../src/components/ask/View.tsx) |
| Texture Paint (experimental) | `texture-paint` | many | [`components/texture-paint/model.ts`](../src/components/texture-paint/model.ts) |
| Pixel Art | `pixel-art` | many | [`components/pixel-art/View.tsx`](../src/components/pixel-art/View.tsx); v0.29 shape layers: optional `layers[].vector` and `shapes` ("layerId:frameId" → `{ key, list }`, see [`shared/pixel/shapes.ts`](../src/shared/pixel/shapes.ts)); the cel PNG is always written too, so older versions show the pixels; v0.29 also `selection` (the selection as run lengths, starting with unselected pixels, so selecting can be undone) and more `layers[].blend` values (`overlay`, `darken`, `lighten`, `difference`, `subtract`, `hardlight`, `softlight`, `dodge`, `burn`), `celOpacity` ("layerId:frameId" → 0..1, fades), `layers[].group` (group name) `tags[].repeat`, `layers[].sub` (line, curve, rectangle or ellipse layer under that layer), shapes' `box` (`rect`/`ellipse`: resizing keeps the shape), `layers[].allTiles`, `references` (floating reference images) and `layers[].blend` now also any of Draw's blend mode ids |
| Card Designer | `card-designer` | many | [`components/card-designer/model.ts`](../src/components/card-designer/model.ts) |
| Vector (experimental) | `vector` | many | [`components/vector/model.ts`](../src/components/vector/model.ts); v0.31: node kind `vpath` (`paths`: sub-paths of anchors `{ p: [x, y], in?, out?, kind? }` in VectorCraft's form, `width`, `height`, `evenOdd`, `from` = shapes it was combined from), arrow shape, optional look fields `gradAngle`, `gradRadial`, `strokeDash`, `strokeSharp`, `glow`, `shadowColor`, `shadowSize`, `groupId` on every item, text `fontFamily`/`bold`/`italic`/`align`, document `snap` and `crisp`. Older versions don't know `vpath` |
| Material Lab (experimental) | `material` | many | [`shared/material/material.ts`](../src/shared/material/material.ts) (`MaterialDoc`): `graph` is a Material Maker `.ptex` graph (JSON), `from` the gallery id it started from, `variation` the "Surprise me" roll; the map pictures are rebuilt on each device, never saved |
| Code Studio (experimental) | `code` | many | [`components/code/model.ts`](../src/components/code/model.ts) (`CodeDoc`): `folder.path` (the game folder on the computer that set it up; every computer may point elsewhere, kept on that computer only), `tabs` (`{ id, path }`, paths inside the game folder with `/`), `activeId`. The code itself is **not** in the project: it stays in the game folder |
| Custom List | `custom-list` | many | [`components/custom-list/model.ts`](../src/components/custom-list/model.ts) |
| Status Effects & Reactions | `status-effects` | one (`status-effects`) | [`components/status-effects/model.ts`](../src/components/status-effects/model.ts) (`StatusDoc`): `items` (effects), `reactions` (element `first` then `second`, or with `on: 'effect'` effect ids), `elements`; optional `unit`, `auraSeconds` |
| Relationships | `relationships` | one (`relationships`) | [`components/relationships/model.ts`](../src/components/relationships/model.ts) (`RelationshipsDoc`): `items` (bonds, by `characterId`), `actions`, `moodPoints`, `giftsPerDay` |
| Live-Service Planner | `live-ops` | many | [`components/live-ops/model.ts`](../src/components/live-ops/model.ts) (`LiveOpsDoc`): weeks from launch week 0; starts may be fractions of a week (days); optional `rows` (0.35+): rows the person names, each `{ id, name, color, items: [{ id, name, startWeek, weeks, notes }] }` |
| Behaviour Designer | `behaviour` | many | [`components/behaviour/model.ts`](../src/components/behaviour/model.ts) (`BehaviourDoc`): a canvas `scene` with `bh-state` nodes (optional `values`, `onEnter`), `bh-group` boxes (`width`, `height`, `entryId`) and `connector` arrows carrying `conds` + `join` + `priority` (older files have one `cond`, still written as the first of `conds`), plus `routine` (blocks with optional `days`, `stateId`), `users`, and optional `vars`, `fields`, `kinds`, `distanceUnit`. All later fields are optional, so older files load unchanged |

Plugin tools use the type `plugin.<plugin id>` and store their documents the same way ([PLUGINS.md](PLUGINS.md)).

**Missing tools (after 0.35):** four new document types above, and optional fields on existing ones: `abilities` items may have `applies` (status effects they put on the target); `economy` documents may have `meters` and `meterActions`; `gacha` documents may have `kind: 'offers'` with an `offers` object; `damage-calculator` presets may have `ttk` and `stack`; `status-effects` may have `unit` and `auraSeconds`, its effects `tags`, `cancelsTags`, `blocks`, `blocksTags` and `stats[].flat`, its reactions `on`. All are additive. Older versions and the mobile app before its submodule bump keep these files untouched, show the four new tools as not available, show an offers document as a chest, and ignore the other new fields.

**Live-Service Planner (0.35):** a `live-ops` document may have `passes` (a list of passes, each with optional `id`, `name`, `startWeek`) and `profiles` (`{ name, hoursPerDay }` player types). When `passes` is written the old single `pass` is set to `null`. Banners may have `links` (anything featured besides characters) and `color`; versions may have `milestoneId`. Event, banner, pass and store starts may be fractions of a week (days are sevenths). All additive: older versions and the mobile app before its submodule bump ignore the new fields, so a plan edited here shows no pass there and day starts round to the nearest day.

**Draw past the canvas (v0.31):** a `sketch` document may have an optional `frame` (`{ x, y, w, h }`): the canvas the person picked, inside a working area of `width` × `height` that grew because paint or moved pixels went past its edges. Layer PNGs are saved at the working size; exports are cut to the frame. Missing `frame` means the whole working area is the canvas. Older versions and the mobile app before its submodule bump ignore it and show the whole working area as the picture.

**Blurred canvas background (v0.31):** a `sketch` document may have an optional `frosted` colour. With `backgroundColor: null` it means the canvas shows what is behind it blurred and tinted with that colour; exports are see-through as for a transparent canvas. Missing means a plain transparent canvas, so older versions and the mobile app before its submodule bump show a Blurred drawing as transparent.

**Outline layers (0.35):** a `sketch` layer or group may have an optional `outline` (`{ size, color, color2?, where: 'outside' | 'center' | 'inside', sharpness, roundness, opacity?, second?: { size, color } }`, see [`shared/sketch/outline.ts`](../src/shared/sketch/outline.ts)). The layer's PNG keeps only what was painted; the outline is drawn live on top when the picture is shown or exported. Older versions and the mobile app before its submodule bump ignore the field and show the layer without its outline (Rasterize first to keep the outline there).

**Texture Paint channels (0.36):** a `texture-paint` document may have `channels` (`roughness`, `metal`, `height`: each a full `sketch` layer stack drawn in greys) and `pending` (per channel, material layers `{ name, image, mask? }` that go into that channel's layers when it is next opened). The colour layers stay the document's own, so older versions open it and show the colour only.

**Level Layout auto-tiling (0.36):** a picture layer may have `terrain` (`"x,y"` → terrain id), and the tileset library document may have `terrains` (`{ id, name, set, mode: 'match' | 'sides' | 'corners', color, tiles: { "column:row": bits } }`, see [`components/level-layout/terrain.ts`](../src/components/level-layout/terrain.ts)). The chosen tiles are written into `art` as usual, so older versions show the level unchanged.

**ASCII layers (0.35):** a `sketch` layer may have an optional `ascii` (the ASCII art adjustment's values: `{ v, curves, gradient, center, seed, ascii?: { chars?, ink?, paper?, text?, marks? } }`; `marks` are the sign brushes' cells, keyed `"x,y"` (pixel corner of the cell) with `{ s?: sign, d?: steps darker (+) or lighter (-), c?: colour }`; `v.set` 4 = Braille, 5 = Lines only, 6 = Your text (older versions show those as Blocks), `v.invert` and `v.scatter` are new, see [`shared/sketch/ascii.ts`](../src/shared/sketch/ascii.ts)); what is painted on it is shown as letters, drawn live. The layer's PNG keeps only what was painted, so older versions and the mobile app before its submodule bump show the paint without letters (Rasterize first to keep the letters). Adjustment layers may also have `adjust.id: 'ascii'`; older versions don't know it and show such a layer wrongly (as a gradient map on the GPU, or no change), so hide it there.

**Pitch Deck (v0.35):** a `pitch` document may have optional `theme` (theme id) and `ratio` (`'16:9'`, `'4:3'`); each slide may have optional `objects` (free text boxes, pictures and shapes in slide pixels, 1920 or 1440 x 1080, each with an `id`; see `Obj` in [`components/pitch/model.ts`](../src/components/pitch/model.ts)), `notes`, `bg`, `bgImage`, `transition` and `hidden`, and a new layout `'blank'`. Older versions and the mobile app before its submodule bump show the layout parts only; free objects are kept in the file but not shown.

**Animated layers (v0.35):** a `sketch` layer may have an optional `wiggle` (`{ frames, fps, brushes, strokes }`, see `LayerWiggle` in [`shared/sketch/model.ts`](../src/shared/sketch/model.ts)). The layer's PNG is frame 1, a normal still picture; the other frames are painted again from `strokes` (each `{ id, brushKey, color, erase?, smudge?, seed, points }`, `points` as flat x, y, pressure numbers) with the brushes in `brushes` (`BrushSettings` by key, each stored once). Older versions and the mobile app before its submodule bump show the layer as the still picture; paint added there lands on frame 1 only. Removing `wiggle` makes it a normal layer. `BrushSettings` got the optional `wiggle` (0..1) and `wiggleStyle` (`'boil'`, `'wave'`).

**Cosmos art styles (0.35):** a `cosmos` document may have optional `style` (`'painted' | 'pixel' | 'flat' | 'custom'`, absent = painted), `customArt` (kind → `assets/images/...` picture) and `customTint` (absent = true); a body may have an optional `look` (which of the style's pictures). All additive: older versions and the mobile app before its submodule bump ignore them and draw their old balls.

**Rotate object layers (0.35):** a `sketch` layer may have an optional `model3d` (`{ src, image, first, base, turn, shape }`, see `LayerModel3d` in [`shared/sketch/model.ts`](../src/shared/sketch/model.ts)): the last 3D object Rotate object dropped on it, so it can be turned again. `src` is the flat drawing it was made from and `image` the turned picture as it landed (both document-size PNG assets), `first`/`base` the transform states, `turn` the angles and `shape` the 3D settings. It is removed as soon as the layer changes in any other way. The layer's PNG is always the picture, so older versions and the mobile app before its submodule bump just ignore the field.

**Undo history between sessions (v0.31)** lives in `.history/` (Pixel Art: `.history/pixel-art/<id>.json`; Draw: `.history/sketch/<id>/index.json` plus one compressed file of changed tiles per step). It stays on this computer: git sync, project zips and rolling backups leave it out, and the document files are unchanged. A history that no longer matches its document is ignored.

**Scope versions (0.35):** the `scope` document may have an optional `versions` list (`{ id, name, capacity, notes, items, state?, target?, lockedAt?, shippedAt? }`; `state` is `planned`, `active` or `shipped`, `target` a `YYYY-MM-DD` release day, the others ISO times). Each item is `{ id, mark: 'planned' | 'added' | 'cut', ref?, feature?, reason?, log?, movedTo? }`: `ref` links a full-plan feature by id, `feature` holds a feature only that version has, `reason` says why it was cut, `log` is its history (`{ at, mark, note? }`, oldest first) and `movedTo` the version id it moved on to. Full-plan features may have an optional `addedIn` (the version id that fed them back). Older versions and the mobile app before its submodule bump keep these fields when they save and ignore them; a link to a feature deleted there is skipped.

**Brushes** are not in the project: they live in the app's brush library and in `.egdbrush` files, as `BrushSettings` ([`shared/sketch/brushes.ts`](../src/shared/sketch/brushes.ts)). v0.31 added the optional `ribbon` (`'off'`, `'stretch'`, `'tile'`), `shaded` and `capStart`/`capEnd` (image data URLs); missing means off. A see-through shape image is now stored with its greys (alpha = shape, grey = light and dark) instead of as a grey mask. The mobile app shows these only after its EVLMG Designer submodule is bumped to v0.31; older versions ignore the fields and stamp the image as before.

## Rules for changing the format

1. **Add, don't change.** New fields are optional (`field?: …`) and the code works when they are missing. Old files, teammates on an older version and the mobile app (which reuses this code at a pinned version) must keep opening the project.
2. **Never rename or remove a field** without bumping `SCHEMA_VERSION` in [`core/model/project.ts`](../src/core/model/project.ts) and adding a migration in `migrate()` in [`core/project/versioned.ts`](../src/core/project/versioned.ts). Note the change in the mobile repository's docs too.
3. **Ids stay ids.** Translations, links, jumps, engine exports and shared editing all match by id.
4. **New tools** add their type to `COMPONENT_TYPES` in [`core/model/components.ts`](../src/core/model/components.ts), get a folder in `src/components/`, and a guide entry in `shell/help/guide.ts` (TypeScript reminds you).

## Reading a project from a script

`npm run export -- <project folder> <godot|unity|unreal|json> <output folder>` writes the engine export without opening the app ([`scripts/egd-export.ts`](../scripts/egd-export.ts)). It is also a small example of reading the files: unwrap `data`, read `project.json` for the document list, then each `components/<tool>/<id>.json`.
