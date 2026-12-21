<p align="center">
  <img src="docs/images/logo.png" width="128" alt="EVLMG Designer logo">
</p>

<h1 align="center">Eve.Lopment Games Designer</h1>

<p align="center"><i>EVLMG Designer for short</i></p>

<p align="center">
  <img src="https://img.shields.io/badge/%F0%9F%9A%A7%20status-UNDER%20CONSTRUCTION-FFC800?style=for-the-badge&labelColor=1a1a1a" alt="Under construction">
</p>

<p align="center">
  <a href="https://github.com/Evelynnsrepos/EVLMG-Designer/releases/latest"><b>⬇ Download</b></a> ·
  <a href="#-crash-course">Crash course</a> ·
  <a href="#-install">Install</a> ·
  <a href="#-git-sync">Git sync</a> ·
  <a href="#-all-the-tools">All the tools</a> ·
  <a href="#-for-developers">For developers</a>
</p>

<p align="center">
  <a href="https://discord.gg/AGfaBwNKfN"><img src="https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white" alt="Discord"></a>
  <a href="https://www.youtube.com/@EvelopmentGames"><img src="https://img.shields.io/badge/YouTube-Eve.Lopment%20Games-FF0000?logo=youtube&logoColor=white" alt="YouTube"></a>
  <a href="https://www.instagram.com/evelopmentgames/"><img src="https://img.shields.io/badge/Instagram-evelopmentgames-E4405F?logo=instagram&logoColor=white" alt="Instagram"></a>
  <a href="http://onee.page/evelopmentgames"><img src="https://img.shields.io/badge/Website-onee.page-8A2BE2" alt="Website"></a>
  <img src="https://img.shields.io/badge/license-GPL--3.0-blue" alt="License: GPL-3.0">
</p>

<p align="center">
  <a href="https://ko-fi.com/evelynnevlmg"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi"></a>
</p>

<p align="center">
  <a href="docs/media/evlmg-showcase.mp4"><img src="docs/images/preview-showcase.webp" width="800" alt="EVLMG Designer trailer: sync your projects for free through your own private GitHub, work together live on the same board, then Writer, story branches, timelines, items, status effects, behaviour, balance, pacing, Draw, ASCII art, pixel art, Material Lab, cards, pitch decks, spreadsheets, Code Studio and tasks: 60 tools in one project"></a>
  <br>
  <a href="docs/media/evlmg-showcase.mp4">▶ Watch the full trailer (0:33)</a>
</p>

<p align="center"><b>One program for designing your whole game.</b></p>

Story, lore wiki, characters, towns, items, enemies, maps, levels, timelines, drawings, mood boards and balancing
calculators all live in one project, and they all know about each other. Free, offline, for Windows, macOS and Linux.

- 🧩 **Everything in one place.** No more juggling a wiki here, a spreadsheet for drop rates there and a whiteboard
  app somewhere else. An item you create can be linked from the Wiki, dropped by an enemy and counted by the
  Resource Calculator.
- 🎨 **Your ideas, made by you.** No AI-generated art or stories: the app never writes stories or makes images for you.
  The optional small helpers are for spell checking and searching only: they check spelling and grammar and search
  your own notes, on your own computer. They are off until you turn them on, and they never write anything for you.
- 🔓 **Fully open source.** The app is [GPL-3.0](LICENSE), and everything it is built from is open source too: all
  libraries (MIT, Apache-2.0, BSD, ISC, MPL-2.0, GPL-3.0 and similar), the English (SCOWL) and German (igerman98,
  GPL) spell check dictionaries, the word frequency lists that sort spelling suggestions
  ([FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave, CC BY-SA 4.0), word pair lists (from [SymSpell](https://github.com/wolfgarbe/SymSpell) by Wolf Garbe, MIT, and [google-books-ngram-frequency](https://github.com/orgtre/google-books-ngram-frequency), both built from the Google Books Ngram data, CC BY 3.0), and the optional helper downloads (llama.cpp, MIT, and Qwen models, Apache-2.0).
  No closed part, no account, no tracking.
- 🏠 **Your data stays yours.** Projects are normal folders on your computer. Nothing is uploaded, nothing is used
  for training.

> [!WARNING]
> ### 🚧 Under construction 🚧
> Every tool works, but this is early development: expect rough edges, and the project format may still change.
> **Your ideas shape what gets built next.** Found a bug, missing a tool, or have an idea?
> Please [open an issue](https://github.com/Evelynnsrepos/EVLMG-Designer/issues/new) or come say hi on
> [Discord](https://discord.gg/AGfaBwNKfN). Every suggestion gets read.

## 🛠 Crash course

The whole app in five minutes.

1. **Start a project.** The launcher shows all your games. Click **New project** and pick a preset (RPG, action,
   roguelike, strategy, visual novel, gacha, cozy, or just writing, drawing, worldbuilding, levels, a tabletop
   campaign or a pitch). You get the right tools, a vision page with pillars and a starter task list.
2. **Open tools from the sidebar.** **Click** a tool to show only that tool, **Shift-click** to open it next to the
   ones already open, or **drag** it onto the screen to split it. Need another tool? **Add tool** at the bottom of the
   sidebar has a search.
3. **Organize the sidebar.** Search it, star favorites so they stay on top, drag tools into your own order, and
   right-click a tool for colors, folders and closing it. Right-click a document under a tool (a deck, a board, a
   drawing) to rename, duplicate or delete it.
4. **Rearrange with `Esc`** (or the Arrange button next to Projects). Layout Mode shows big, easy targets to close, swap or move tool windows.
5. **Hold `Q` for the QuickSelect.** A round menu under your pointer or pen: program actions inside, the current tool's
   actions outside. Point and let go. Every tool's header also has its shortcuts and a size button for tablets.
6. **Jump points.** The crossing-arrows button in every tool's header links it to any other tool, document or entry,
   and lists what points back. On boards, the jump tool (`J`) places a jump point right on the board. Drag a jump point
   out of the list onto a board, into any text (it becomes a `[[link`) or onto an entry's Jump to bar.
7. **Link everything.** Write `[[` in any text to link an article, entry, tool or document. Every entry
   shows what it points at and where it is used, one click away. Jump around and come back with `Alt+Left` and
   `Alt+Right`.
8. **Find anything with `Ctrl+K`.** Tools, documents, items, characters, towns, enemies, wiki articles and commands. **`Tab` shows the Tool map:** every tool and every document (each drawing, each Writer doc) as a bubble with lines for the links between them; type to find one, click (or tap twice) to go there.
9. **Don't worry about saving.** The app saves about a second after every edit (Draw and the Writer save
   at good moments: after a pause, when you leave the window or the tool, and on closing), every tool has undo and redo, and the
   backups go back a month (the last 10, one per day for a week, one per week for a month).
10. **Stuck?** Press `F1` for the built-in guide to every tool. The tour on first launch walks you through the basics.
11. **Ship it.** Turn the project into one game design document (**Design Book**, web page or PDF), or send items,
   characters, towns, enemies, quests, dialogue and translations to **Godot 4, Unity or Unreal**, or as JSON.

<details>
<summary><b>More things worth knowing</b></summary>

- **Work together**: share a project with an invite code and edit it live with others, peer to peer, on Windows, Mac
  and Linux. No account needed; offline changes merge when you reconnect.
- **Work through a server** (optional): put a project on your own
  [EVLMG Designer Server](https://github.com/Evelynnsrepos/Evelopment-Games-Designer-Server) so people can
  join and sync even when nobody else is online. Each person gets their own connect code, for editing, view only or
  comment only (comment codes need a server version that supports them), and the server can offer plugins.
- **Git sync** (optional, one person): every project gets its own private GitHub repository, or use GitLab, Gitea,
  Codeberg or your own server. It gets the latest version when the project opens and saves in the background when you
  leave it, so you can move between your own computers. Import from Git on the start screen downloads it on a new
  computer. A shared project can instead get a push-only Git backup by one member.
- **Search everywhere**: find projects on the start screen, presets and tools when you make a project, and any
  setting in the Settings search.
- **Start screen sections**: sort the start screen into your own sections (Games, YouTube videos, Writing…) as boxes
  you can make narrow or wide, short or tall, move and stack, each with a button to open it full screen, and your
  recent projects in one row. If a tool crashes, it can be reloaded and the report copied or sent to GitHub.
- **Your own project presets**: save the tools you picked as a preset, or make and edit presets in Settings.
- **Your drawings everywhere**: wherever you add a picture, your drawings from Draw are offered first, like stickers.
- **Review status and comments** on every tool window and entry, from Idea to Final, with a Reviews board.
- **Custom categories** (like *Element* or *Faction*) are made once and used on items, characters, towns and enemies.
- **Rarities**: as many rarity systems as you like (Rarity, Tier, Quality…) with colors, borders, icons or your own
  pictures, star or number ratings, and your own fields like drop rates.
- **Safe deleting**: before you delete something, the app shows every place it is used. Links follow renames.
- **Looks**: a glass look (Full, Light or Off in Settings > General) with a bubble QuickSelect, the accent colour everywhere, light and dark themes, a Project look per project (accent, background, wallpaper), a project picture,
  and a font for every tool.
- **Spell check** in English and German with your own word list; names from your project count as correct.
  Made for mixed English and German text and for people who spell by sound: each part of a sentence is checked in
  its own language, and writing hints catch right-spelled wrong words (their/there, das/dass) with a one-line
  explanation and a one-click fix. No AI needed.
  It learns the fixes you pick, can fix a word everywhere at once, and "Fix my text" goes through all
  underlined spots one by one.
  The optional grammar helper comes in Small (1.1 GB), Better (2.5 GB) and Best (4.7 GB).
- **Export a project as a zip** and import it again, for backups or to send to someone.
- **Plugins** add new tools: install one from a GitHub link or a zip in Settings. Plugin tools can use Send to and receive pictures too.
- **One project palette**: the palette "This project (shared)" travels with the project to teammates, other computers and the mobile app, in every colour panel.
- **Earlier versions of every document**: the clock button in a panel header shows versions from the backups and
  restores one (undo works).
- **Hotkey hints** are on from the start: every button with a key shows it small in its corner. Turn them off in
  Settings > General.
- **Settings with tabs and search**: General, Writing, Keys & QuickSelect, Project presets, Git and Plugins.
- **Your own shortcuts**: change any key in Settings; the user guide (`F1`) has a cheatsheet with the default and your key.

</details>

| | |
|---|---|
| <img src="docs/images/story.jpg" alt="Story Branch Writer"> | <img src="docs/images/timeline.jpg" alt="Timeline with a branch"> |
| **Story Branch Writer**: branching stories as a mind map | **Timeline**: history with alternative branches |
| <img src="docs/images/brainstorm.jpg" alt="Brainstorm Board"> | <img src="docs/images/launcher.jpg" alt="Project launcher"> |
| **Brainstorm Board**: notes, pins, string and areas | **Launcher**: all your game projects at a glance |
| <img src="docs/images/tour.jpg" alt="First-launch tour"> | <img src="docs/images/guide.jpg" alt="In-app user guide"> |
| **Guided tour** on first launch | **User guide** for every tool, built in (F1) |

## ⬇ Install

Grab the file for your system from the
[Releases page](https://github.com/Evelynnsrepos/EVLMG-Designer/releases/latest):

| System | File |
|---|---|
| 🪟 Windows | `*_x64-setup.exe` |
| 🍎 macOS (Apple Silicon and Intel) | `*_universal.dmg` (read [Mac](#mac) below first) |
| 🐧 Linux, **recommended** | The **Tauri 3** files of the newest test build: `*Alpha*.AppImage`, `*Alpha*.deb` or `*Alpha*.flatpak` (see below) |
| 🐧 Linux | `*.AppImage` (any distro), `*.deb`, or `*.flatpak` (any distro with Flatpak, NixOS too) |

> [!NOTE]
> EVLMG Designer used to be called *Evelopment Games Designer*. Installers, download files and the installed app still carry
> that name for now, so updates find your existing install and your projects stay where they are.

**Tauri 3 (test builds):** the same app on Tauri 3 with its own built-in Chromium instead of the system's web view.
It comes for every system and replaces the current version in a later stable release. Find it on the
[Releases page](https://github.com/Evelynnsrepos/EVLMG-Designer/releases) under the newest "(in testing, Tauri 3)"
version: files with **Alpha** in the name (Windows `*Alpha*-setup.exe`, Mac `*Alpha*_aarch64.dmg` for Apple Silicon or
`*Alpha*_x64.dmg` for Intel, Linux AppImage, .deb or Flatpak). On Linux, drawing, QuickSelect and the glass look run
smoother and without the graphics glitches. Tauri 3 is still an alpha, so it may be unstable, but it runs better in
our testing. It installs next to the normal version as "Eve.Lopment Games Designer (Tauri alpha)", keeps its own
settings and opens the same project folders. The download is bigger because Chromium comes with it. On Linux it
needs GTK 4 (every current distro has it); on NixOS use the Flatpak or start the AppImage with `appimage-run`.

**Updates:** from version 0.35 on, the start screen tells you when a new version is out. On Windows, macOS and the AppImage one click installs it; the Flatpak updates through your Software app or `flatpak update`. Settings > General > Updates turns the check off.

**Flatpak:** `flatpak install Evelopment.Games.Designer_<version>_x86_64.flatpak`.
On NixOS, turn Flatpak on first with `services.flatpak.enable = true;` in your system configuration.
The test builds' Flatpak (`*Alpha*.flatpak`) has its own update channel: once installed from that file (or with
`flatpak install --from https://evelynnsrepos.github.io/EVLMG-Designer/egd-test.flatpakref`), your Software app and
`flatpak update` bring each new test build. The stable Flatpak never gets test builds.
Drawing slow or the window blank? Settings, General, Drawing speed shows if the graphics card is used and has a
drawing test, plus a graphics mode switch for drivers that don't work well.

**Arch Linux:** `makepkg` builds and installs it as a normal package, with a menu entry and
`pacman -R evelopment-games-designer` to uninstall:

```bash
sudo pacman -S --needed git base-devel
git clone https://github.com/Evelynnsrepos/evelopment-games-designer.git
cd evelopment-games-designer/packaging/arch
makepkg -si
```

### Mac

The app is not signed with a paid Apple developer certificate, so macOS refuses to open it the first time:

1. Open the `.dmg` and drag the app into **Applications**.
2. Open the app once. macOS says it can't be opened. Click **Done** (or **Cancel**).
3. Go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway** next to
   *Evelopment Games Designer*, then confirm.

If macOS says the app "is damaged and can't be opened", that's the download quarantine flag. Clear it in Terminal:

```bash
xattr -dr com.apple.quarantine "/Applications/Evelopment Games Designer.app"
```

## 🔄 Git sync

Use the app on more than one computer, or keep your project's history safe on GitHub. Git sync keeps a project in
your own Git repository, using the Git installed on your computer and your own login. Nothing goes through us.

- **Connect GitHub** once, and every project gets its own **private** repository (`egd-<project name>`) by itself.
- It **gets the latest version** when a project opens and **saves to Git** in the background when you leave it.
  *Sync to Git* and *Sync from Git* do it right away, and a Git mark on the start screen shows each project's state.
- **Import from Git** on the start screen lists your GitHub projects (no address needed when Git is logged in) and
  downloads one, or all that are not on this computer yet.
- **Private only**: Git sync refuses public repositories on every host. One project can allow a public repository in
  its Git sync window, after a red warning.
- **Other hosts**: GitLab, Gitea, Forgejo, Codeberg or your own server work too. *Settings → Git* has login help,
  an address check, and your own branch, commit message and extra Git settings.
- **Changes on two computers come together**: if you changed different things on two computers without syncing, it
  merges them and backs up the state before. Only when both changed the same part does it ask which one to keep.
- **For one person only.** To work on a project together, use *Work together* or a server. A shared project can
  still get a push-only Git backup from one member.

**Setting it up** takes about 10 minutes, once:

1. Install [Git](https://git-scm.com/downloads) (free).
2. Make a free [GitHub account](https://github.com/signup).
3. Log Git in to GitHub once. On Windows, Git shows a sign-in window by itself the first time. On Mac and Linux,
   install [GitHub CLI](https://cli.github.com) and run `gh auth login` in a terminal.
4. In the app, open a project, click **Git sync** in the sidebar and click **Connect GitHub**. That's it.

Using another host? Make an empty, private repository there and paste its address under *Use my own repository
address instead* in the Git sync window.

The Git sync window and the user guide (`F1`) walk you through every step, explain each error message and link to
beginner guides.

## 🧰 All the tools

52 tools, and you only add the ones your game needs.

<details>
<summary><b>Click to see every tool</b></summary>

#### 📋 Lists and world

| Tool | What it does |
|---|---|
| **Item List** | Every item in your game, with images, rarity, value, stats and your own custom categories. Shows which enemies drop each item. |
| **Character List** | Characters with portraits, family, nation, clan, race and links to other characters. |
| **Town List** | Towns with nation, race, religion and links. Cities placed on a map are towns. |
| **Enemy List** | Enemies with combat stats, growth per level, resistances, drop tables and where they are found. |
| **Wiki** | Articles with `[[links]]`, articles made from any item, character, town or enemy (with a live info box), backlinks and a connection map. |
| **Factions** | Factions with leaders, members and towns, and a matrix of how they feel about each other. |
| **Family Tree** | Characters from the Character List as a family tree with parents, children and partners. |
| **Relationships** | Bonds between the player, characters and factions: ranks above and below zero with their own names, points per rank, decay and a cap, your own gift moods, what each rank unlocks and needs, pick-one groups, a network view, when they're free and how many days (or missions, turns…) it takes. |
| **Map Creator** | Cities, streets, terrain stamps and zones (like the land of a faction) on a blank map, with PNG export. Cities are linked to the Town List; zones link to factions, characters, documents and more. |
| **Cosmos Creator** | Universes, galaxies, solar systems, planets, moons and more in an isometric view, with your own pictures for any body. |
| **Names & Languages** | Generate names in about 50 real-world styles (German, Polish, Japanese…) or from a made-up language's sounds, and build that language with a dictionary and translator. |
| **Calendar & Eras** | Your world's months, weekdays and eras, a month view and a date calculator; timelines show era years. |
| **Custom List** | Your own kind of entry (vehicles, buildings, perks, biomes…) with the fields you choose: text, numbers with units, yes/no, choice lists, pictures and links to items, characters, towns and enemies. Exported to your engine and collected for translation. |
| **History** | Earlier versions of items, characters, towns and enemies: compare what changed and restore. |

#### ✍️ Story and writing

| Tool | What it does |
|---|---|
| **Writer** | Rich text documents for design docs, scripts and dialogue, with fonts and sizes, images you can size and let the text flow around, live word count, Markdown/text export, PDF through the print dialog and Markdown import. A per-document Markdown Syntax switch adds typing shortcuts like `==highlight==`, `- [ ]` checklists, `> [!note]` callouts, tags, footnotes and tables, and turns pasted Markdown into formatting. An insert menu (+ button, or type `/`) and a Markdown help panel show what to type for each format, with an outline of headings, find and replace, tables, and text size, line spacing and page width to read comfortably. A tabbed toolbar (Home, Insert, Review, View, Markdown) adds paragraph styles, superscript, subscript, small caps, change case, text and highlight colours, copy formatting, indent and alignment, a table of contents that updates itself, page breaks, symbols, read aloud, a page view, Edit as Markdown, per-paragraph line spacing, table tools, comments in the margin, optional track changes, headers, footers and page numbers, and web page (.html) and .docx export. |
| **Story Branch Writer** | Mind-map style branching stories: create, branch, connect and sever nodes, with + Add next under each node, start and ending markers, choice text on arrows, a story check for dead ends, Play through to test it like a player, Tidy up and export for Twine. Stories also go into the Design Book. |
| **Timeline** | Timelines with optional years, events with images, and branches for alternative histories (press `B`). |
| **Quest Designer** | Quests with givers, places, objectives, rewards and chains shown as a graph, plus flags shared with the Dialogue Editor. |
| **Dialogue Editor** | Branching conversations as a graph with speakers, choices, conditions and flags, a play-through mode, and export to JSON, Yarn Spinner or Ink. |
| **Writing Principles** | Story and game-writing rules (show, don't tell; save the player from themselves…) and story structures like the Hero's Journey, ready to extend and sort. |
| **Storyboard** | Plan cutscenes, YouTube videos or anime episodes: scenes, cuts and panels with shot, camera, timing in seconds + frames, action, dialogue, notes and status; draw panels in Draw, link the script in the Writer, play the animatic with sound, and export PDF storyboard sheets, video with sound, subtitles (SRT), the sound mix (WAV), shot list or Pitch Deck slides. The layout fits any panel width, also next to another tool. |
| **Localization** | A string table of every player-facing text in every language, collected from the project, with CSV import and export. Texts whose source changed are marked "needs update", and one language can go to translators as XLIFF or PO (Godot reads PO). |
| **Ask Your Project** | Optional: search your own notes and find contradictions, with the helper running only on your computer. It only searches and never writes for you. |

#### 🎨 Art and boards

| Tool | What it does |
|---|---|
| **Draw** | A full painting app: pen pressure and tilt (read straight from the pen driver on Linux), about 170 editable brushes, among them ropes, chains, ribbons, grass and leaves, comic outline brushes and hair brushes for coils, braids, cornrows, twists, locs, waves and edges (plus .abr, .brush and .brushset import), a Brush Studio with an Easy page for making your own, 26 blend modes, groups, masks and adjustment layers, a background colour under the layers you can switch off for see-through, selections with copy, cut and paste and transform (Rotate object turns a drawing as a 3D shape with thickness, edge width and roundness, light direction and colour and a back of your choice, and you can turn it again later; Mold object bends it like a puppet, with pins anywhere, parts that bend on their own, front and back for overlaps, and poses you can copy to the next frame), adjustments (among them Remove background / Values to opacity: any colour, white or black turns see-through, with range and softness, also as an adjustment layer), liquify, guides and symmetry, shape snap (draw roughly, keep holding: circles, tilted ellipses and boxes, arcs; hold longer for a perfect one, with a Shaky hands preset), outline layers and an Outliner (live or fixed outlines with one or two lines, around a layer, a group or a selection), text layers, ASCII art layers (paint with any brush and see letters, 8 letter sets including box lines and your own, quick looks with previews and looks of your own, sign brushes for lines, box frames, shading and cell fills, export as text, a coloured web page, terminal colours or a picture), animation with sprite sheet export (Godot 4, GameMaker, PNG + JSON), time-lapse, painting on the graphics card (falls back by itself on older computers), painting and moving past the canvas edge (optional, off by default), a layer picker (`K`), 250 undo steps (selections, layers and guides included; the last 100 come back after you close the app), canvases up to 8K, a light preview (lamps you move around 3D objects, a planar head, a posable figure or your own models, with light presets, contact shadows, colour picking and pinning as a reference), layers that float or dock (with a Bring back button if they get lost), and PSD import and export. |
| **Pixel Art** | Sprites, animations, tilesets and tilemaps on exact pixels that stay sharp at every zoom: live lines, curves, rectangles and ellipses on their own small layers that you can drag into shape later (Ctrl keeps a perfect square or circle), shape layers with in-betweens between key frames, a pencil that snaps rough shapes clean, spray, lasso fill, dithered gradients, a shade brush, pixel text in any font, inks, pen pressure, mirror and seamless drawing, rectangle, ellipse, lasso, polygon and magic wand selections with tolerance, grow, shrink and scale or rotate handles, flip, pixel rotate, outline, adjust colours and effects, canvas size, trim and crop, Draw's colour panel, palettes with a ramp maker, ready-made palettes and a palette switch that connects old colours to new ones, palette-only and gray modes and palette variants, layers in Draw's look with all of Draw's blend modes, groups and per-frame opacity, panels that pop out, floating reference images, frames with onion skin, linked frames, drag-to-reorder, tags with repeats and a preview, tilesets with the current tile outlined, Ctrl+arrow keys to the next tile, layers on all tiles and tiles played as an animation, tile maps with random and mirrored tiles, new tiles drawn right on the map and maps rebuilt from a picture, sprites that play on characters, enemies, items, abilities and achievements, and export as PNG, GIF, sprite sheet + JSON, GameMaker strip, Godot SpriteFrames or .aseprite. Every change can be undone and redone. Opens .ase, .aseprite, GIF, APNG and sprite sheets. |
| **Card Designer** | Pick a card size, then design card fronts and backs on real layers (select and move only what is on the active layer, lock layers so nothing on them changes), fields with choice lists (pick Tank, Bruiser… per card from a dropdown), text that fills in each card's values with `{Name}` (new cards keep every field box), picture fields, colour slots that recolour the whole deck at once, colour variants for factions or rarities, per-card colours and layers, foil items and layers, picture import by drag and drop with right-click replace and fit, snapping to the bleed, cut and safe lines, and a free font pack. Fill the deck in a table, from a live Spreadsheet, or once from a CSV file or Spreadsheet (rows update cards by name or add new ones, columns map to fields, own-text boxes or pictures), then export from one export window with a live preview: print at home (pages with crop marks and double-sided backs, PDF or PNG, any paper), print shops (exact sizes for MakePlayingCards and The Game Crafter, or one-card-per-page PDFs with 3 mm or 1/8 inch bleed), janky photo-station prints with front and back side by side to fold, Tabletop Simulator (a deck ready to spawn, or card sheets for online games), Godot (card pictures or a sprite sheet with .tres files, plus deck.json) and the deck as JSON or a spreadsheet (CSV). The export window remembers every export and its settings and can match another deck's exports, so two versions of a set come out the same. Bleed added on export never changes your design, warnings point out text over the safe line and soft or missing pictures, and foil masks go to print shops. Pictures from Draw, Pixel Art, Vector and Texture Paint arrive on the shown card with Send to. |
| **Vector** (experimental) | Clean shapes for inventory and skill icons, app icons, logos, buttons, health bars and panels: pick what you are making for the right size, add live shapes (box, circle, polygon, star, ring, heart, shield, cross, gear, speech bubble, arrow, line) with sliders like rounded corners and points, combine them (join, cut out, keep or remove the overlap, split, shape builder, grow/shrink, outline to shape) with exact shape maths from VectorCraft, draw lines and your own shapes with the line, pen and pencil tools and edit every point (pick several and line them up, cut, join, round corners, fewer points), put things inside a shape, mirror while drawing, live repeats around a point or in a grid, symbols shared by every drawing, several drawings per file for icon sets, button states (hover, pressed, disabled), stretch edges (9-slice) for panels, line ends (arrows, dots, squares, bars and more) with tips, corners, dash patterns and thinner ends, outlines in the middle, inside or outside, import SVG, one-click looks (flat, game icon, glossy, glow, outline), gradients with many colours (straight or round, dragged right on the shape, fading to see-through), shadows and glows, an eyedropper, fonts for text, number boxes, align and spread, groups, copy and paste, snapping to edges, middles, points, outlines, guides, angles, equal gaps and a grid, rulers with guides, crisp pixels, layers with small pictures that pop out into their own window, a Draw-style layout with the tools on top and Look, Place and Layers tabs, a preview at 16 to 128 px on dark, light and in an inventory slot, and save as PNG at any sizes or SVG. Send an icon to a card, the Asset Pool or a Moodboard, or export every icon of the project for Godot (sprite sheet + .tres, style boxes for stretch edges). |
| **Texture Paint** (experimental) | Paint 3D models (GLB, OBJ, FBX) on the model and on its texture side by side, with every Draw brush. Fill a whole part with one click (a loose piece, a flat side, a ring of faces, a UV island, a material…) add shape maps baked from the model (shadows in corners, seams and gaps, edges and creases, thickness, sky exposure, height), and add wear where it belongs (worn edges, dirt, dust, rain streaks, drips, grime) with How much and Break up sliders, all undoable. Export PNG or GLB, or send the texture to the Asset Pool or a Moodboard. |
| **Material Lab** (experimental) | Make tiling materials for games (stone, wood, metal, fabric…): start from a gallery of ready materials, change them with simple sliders or Surprise me, see them big on a lit ball, tiled or as pixel art with five lights, edit the node graph if you want to, and save the maps (colour, normal, roughness, metal, height…) as PNGs in a ZIP with a ready Godot material (.tres), or send the colour map to the Asset Pool and other tools. |
| **Code Studio** (experimental) | A code editor for your Godot 4 game, next to its design: open the game folder, get completion, hover help, errors, jump to definition and rename straight from your own Godot (the open editor, or one started hidden in the background), run the game or the open scene with F5 / F6 and click errors in the output to jump to their line. Your design data works inside the code: item, character, enemy, quest and data-tool ids and translation keys complete as you type, hover shows the entry, Ctrl+click opens it, and wrong or deleted ids are underlined with a fix. Optional Combo mode adds sparks, a little shake, a combo counter and blips while typing (off by default). Your code stays in the game folder; nothing is copied into the project. |
| **Moodboard** | Images, cutouts (shapes or freehand lasso), text, shapes, an eraser and a layers panel, with an always-on-top layer for drawings. |
| **Design Language** | The look of your game on one board. Works like the Moodboard: images, cutouts, and your drawings from Draw as stickers. |
| **Brainstorm Board** | Drawing, sticky notes, shapes, images, audio clips and voice recording, pins with string, and named colored areas. |
| **Asset Pool** | Every asset the game still needs (icons, sprites, models, sounds, music…), sorted by status, as a list or as big pictures, with the pictures and the files themselves (sounds play right there, models and source files are kept with the asset). Who makes it, due date and priority, with one click to put it on the Task Board. Add one for every item, character, town or enemy at once, or paste a checklist and each kind is guessed from its name. Draw, Pixel Art, the Card Designer and Texture Paint send their pictures straight in. Every asset can be found with Ctrl+K, linked with [[ ]] in the Wiki and Writer, and goes into the Design Book. |
| **UI Flow** | Menu and screen mockups in phone, tablet or desktop frames with buttons, sliders and lists, joined with arrows. |

#### 🗺 Levels and gameplay

| Tool | What it does |
|---|---|
| **Level Layout** | Paint levels and dungeons on a square or isometric grid: doors, enemies, loot, spawns and numbered notes, select and move (per layer), brush sizes and zoom from 10 to 800 %, a see-through brush preview with snapping, stamps that repeat as you drag (fences, paths) and Shift for straight lines, and Scatter for details like rocks and flowers (scatter sets with tile groups, amount, spacing, clumping, only-on and re-roll). Tilesets shared by every level in a panel like Godot's (search, folders, colours, pop-out), multi-tile stamps, layers for see-through things, an import window with the grid, sharp pixel art, tiles that block movement (walls, fences, houses), and export as a Godot 4 TileMap scene with collision or a Tiled map (.tmx). |
| **Gameplay Loop** | The loop players repeat as a circular timeline: flesh out each step, size steps by time, and branch notes off them. |
| **Skill Tree** | Skill and talent trees with ranks, costs and requirements, plus a build planner. |
| **Abilities & Spells** | Abilities and spells with costs, cooldowns, numbers from Damage Calculator formulas and the status effects they apply. |
| **Status Effects & Reactions** | Your own effects with durations in seconds or turns, stacks, ticks, changes to any stat (percent or flat), your own types, cleanses and immunities, plus what happens when two elements or two effects meet. The Combat Simulator plays them out. |
| **Behaviour Designer** | How enemies, NPCs, bosses or any actor decide what to do: states and groups (phases) joined by arrows with one or more conditions (and/or, checked in order), variables, your own fields and condition types, a step-through test, daily routines by weekday, and a plain state machine in the engine export. |
| **Crafting & Recipes** | Recipes with ingredients, stations and times, a crafting tree and the raw materials anything needs. |
| **Wave Planner** | Waves of enemies with timing, health growth and drops, the damage per second each wave needs, and which weapons can keep up. |
| **Achievements** | Achievements with how they unlock, points, rewards, hidden ones and how rare they should be. |
| **Pacing Graph** | The player journey as beats on a graph of intensity, story stakes or your own curves, with pacing advice. |

#### 🧮 Numbers and balancing

| Tool | What it does |
|---|---|
| **Damage Calculator** | A library of game damage formulas (elemental reactions, armor, crits, damage over time, resistances), plus your own formulas, a time-to-kill comparison of weapons over distance, and a score stack for card-game scoring. |
| **Level Calculator** | XP curves, stat growth, and damage per level against a fixed defense or an enemy from your Enemy List. |
| **Resource Calculator** | How many resources and how much play time a goal takes, using level-up costs and enemy drop rates. |
| **Combat Simulator** | Two teams fight many times with a damage formula: win rates, fight length, damage and an example fight. |
| **Economy Simulator** | Currency sources and sinks simulated over hours of play: balances, purchases and inflation warnings, plus a meter simulator: bars like hunger, mood, fuel or energy with formulas, levels (below, above, empty, full) that add Status Effects or drain other meters, actions on a clock or when needed, and offline refills per player type. |
| **Gacha & Loot Simulator** | Banner rates, hard and soft pity and 50/50s simulated over thousands of players, chest and drop table chances, and pick-1-of-N offers for shops and level-ups. |
| **Balance Dashboard** | Item and enemy numbers that stick out, the enemy difficulty curve and gaps in your data. |
| **Spreadsheet** | Excel-style sheets: hundreds of Excel functions, formulas across sheets, a fill handle, cell formatting, Damage Calculator results in cells, `=STAT("Iron Sword", "Damage")` and live tables that read your lists (type over a STAT cell to change the entry), CSV and Excel (.xlsx) import and export, charts, and frozen rows and columns. |

#### 📌 Planning and pitching

| Tool | What it does |
|---|---|
| **Vision & Pillars** | Elevator pitch, vision, player fantasy, selling points, design pillars, references and anti-goals on one page. |
| **Scope Planner** | Every feature sorted into must, should, could, won't and cut, with effort against the days you have. Versions and updates with release days, scope lock, planned / added / cut with reasons and history, shipping with carry-over, a roadmap of all versions and Markdown patch notes. |
| **Task Board** | A to-do board with pictures, your own columns and categories, tasks linked to the entries they are about, estimates, milestones, "waits for" blockers and CSV for Jira or Linear. |
| **Live-Service Planner** | The weeks after launch: versions and seasons, events, gacha banners, a battle pass and the store, with rerun warnings and battle pass days per player type. |
| **Playtests** | Playtest sessions with scores and findings, scores per build and every open problem in one place. |
| **Reviews** | Everything with a status or comments on one board, with a "needs review" filter. Approvals remember who signed off and show "changed since" when the content changes. |
| **Pitch Deck** | Slides built from your vision, pillars, characters and items, or free slides with text, pictures and shapes; themes, transitions, click-by-click builds, speaker notes and a presenter view. Exports .pptx (PowerPoint, Keynote, Google Slides), .odp (LibreOffice), PDF and slide pictures. |

</details>

## 💬 Community

Made by **Eve.Lopment Games**. Follow along, share what you build, and suggest features:

- Discord: https://discord.gg/AGfaBwNKfN
- YouTube: https://www.youtube.com/@EvelopmentGames
- Instagram: https://www.instagram.com/evelopmentgames/
- Website: http://onee.page/evelopmentgames
- Like the app? You can buy me a coffee on [Ko-fi](https://ko-fi.com/evelynnevlmg). It stays free either way.
- Ideas and bugs: [open an issue](https://github.com/Evelynnsrepos/EVLMG-Designer/issues/new)

## 👩‍💻 For developers

Built with [Tauri 2](https://tauri.app), React, TypeScript, [Konva](https://konvajs.org) and [TipTap](https://tiptap.dev).
The product spec is in [`docs/SPEC.md`](docs/SPEC.md), [`AGENTS.md`](AGENTS.md) explains how the code is organised,
[`docs/PLUGINS.md`](docs/PLUGINS.md) shows how to make your own tools as plugins, and [`docs/FORMAT.md`](docs/FORMAT.md) describes the project files.

```bash
npm test             # unit tests
npm run typecheck    # TypeScript
npm run lint         # oxlint
```

Build servers can export a project's data without opening the app, with the same files as Engine export:

```bash
npm run export -- <project folder> <godot|unity|unreal|json> <game project folder>
```

Pull requests are welcome. For bigger changes, open an issue first so we can talk about it.

<details>
<summary><b>Build it from source</b> (takes a few minutes the first time)</summary>

#### 1. Install the prerequisites

**Windows 10/11**
1. [Node.js](https://nodejs.org) 20 or newer (the LTS installer is fine).
2. [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/). In the installer, tick **Desktop development with C++**.
3. [Rust](https://rustup.rs): run the installer and keep the defaults. Or in a terminal: `winget install Rustlang.Rustup`
4. WebView2 is already part of Windows 10 and 11.

**macOS 10.13 or newer** (Apple Silicon or Intel)
1. Xcode Command Line Tools: in Terminal run `xcode-select --install`.
2. [Rust](https://rustup.rs): `curl --proto '=https' --tlsv1.2 https://sh.rustup.rs -sSf | sh`
3. [Node.js](https://nodejs.org) 20 or newer.

**Linux (Debian/Ubuntu)**

```bash
sudo apt update
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
curl --proto '=https' --tlsv1.2 https://sh.rustup.rs -sSf | sh
```

Then install [Node.js](https://nodejs.org) 20 or newer.

**Arch Linux**

```bash
sudo pacman -S --needed webkit2gtk-4.1 base-devel curl wget file openssl appmenu-gtk-module libappindicator-gtk3 librsvg xdotool rustup nodejs npm
rustup default stable
```

For other distributions, see the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/#linux).

#### 2. Get the code

```bash
git clone https://github.com/Evelynnsrepos/evelopment-games-designer.git
cd evelopment-games-designer
npm install
```

(Or use **Code → Download ZIP** on GitHub, unzip it, and run `npm install` inside the folder.)

#### 3. Run or build it

```bash
npm run tauri dev      # run the app
npm run tauri build    # build an installer
```

The installers end up in `src-tauri/target/release/bundle/`:

| System | Files |
|---|---|
| Windows | `msi/*.msi` and `nsis/*-setup.exe` |
| macOS | `dmg/*.dmg` and `macos/*.app` |
| Linux | `appimage/*.AppImage` (runs on any distro) and `deb/*.deb` |

Apps you build yourself skip the Mac first-launch steps.

#### Just want to look around?

`npm install` then `npm run dev` opens the app in your web browser at http://localhost:5173 without Rust.
In the browser, projects are kept in browser storage instead of real folders, so use the desktop app for real work.

</details>

## 🔒 Privacy

No account, no telemetry, no tracking. Each project is a normal folder of JSON files plus an `assets/` folder in
`Documents/Evelopment Games Designer/`, easy to back up and readable, and it works fully offline.

The app only goes online when you use it to: **working together** connects computers directly (peer to peer,
end-to-end encrypted), using public relay servers by [n0](https://n0.computer) (iroh) only to find each other or when a
direct connection is not possible. Relays cannot read your project; people you work with can see your IP address on
direct connections. **Working through a server** sends the project to that server and nobody else, so only use servers
you trust. **Git sync** sends the project to the repository you enter and nowhere else. Details in the [privacy policy](PRIVACY.md) ([Datenschutzerklärung](DATENSCHUTZ.md)).

## 📜 License

[GNU General Public License v3.0](LICENSE) © 2026 Eve.Lopment Games.

Eve.Lopment Games Designer is free and open source. You may use, study, share and change it. If you share a
changed version, it must also be released under the GPL-3.0 with its source code.

One extra term applies under section 7(b) of the GPL-3.0 (see [`ADDITIONAL-TERMS.md`](ADDITIONAL-TERMS.md)): any version you
share must visibly credit the original, *Eve.Lopment Games Designer by Evelopment Games*, with a link to this repository.
Donating on [Ko-fi](https://ko-fi.com/evelynnevlmg) is welcome but never required.

The planar head in Draw's light preview is ["planarhead-model"](https://sketchfab.com/3d-models/planarhead-model-df4a384d5c3a4b358b6d3b5bd80e6d60) by [Beenga](https://sketchfab.com/beangarik), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), used unchanged. The posable figure is ["Mannequiny"](https://github.com/GDQuest/godot-3d-mannequin) by [GDQuest](https://www.gdquest.com/) (model by Luciano Muñoz), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), used unchanged (see [public/models/CREDITS.md](public/models/CREDITS.md)).

The Cosmos Creator pictures are public domain (CC0) art by [Kenney](https://kenney.nl) (Planets, Particle Pack, Simple Space) and Pixel-boy ([Superpowers asset packs](https://github.com/sparklinlabs/superpowers-asset-packs)); see [public/cosmos/CREDITS.md](public/cosmos/CREDITS.md). Thank you!

The app font, [Lexend Deca](https://github.com/googlefonts/lexend), is under the [SIL Open Font License 1.1](public/fonts/OFL.txt).

The game font pack bundled for cards and every font menu is free to use: Almendra, Atkinson Hyperlegible Next, Bangers, Bebas Neue,
Cinzel, Cinzel Decorative, Crimson Pro, EB Garamond, Fredoka, Grenze Gotisch, IM Fell English, MedievalSharp, OpenDyslexic, Oswald,
Pirata One, Press Start 2P, Uncial Antiqua and JetBrains Mono (used for ASCII art) are under the SIL Open Font License 1.1, and Luckiest Guy is under the Apache License 2.0.
Each font's licence and authors are in [`public/fonts/game/licenses/`](public/fonts/game/licenses/). Thank you to all the font makers!

Material Lab (experimental) gets its node library and its ready materials from [Material Maker](https://github.com/RodZill4/material-maker) by Rodolphe Suescun and
contributors, under the MIT License. The node files, their licence and the list of nodes we left out are in
[`src/shared/material/mm-nodes/`](src/shared/material/mm-nodes/), the materials in [`src/shared/material/examples/`](src/shared/material/examples/). Thank you to the Material Maker team!

Spreadsheet and Card Designer open and save Excel files (.xlsx, .xls, .ods) with [SheetJS](https://sheetjs.com) Community Edition by
SheetJS LLC, under the Apache License 2.0. The package and its licence are in [`vendor/`](vendor/). Thank you!

Texture Paint's Rust core ([`src-tauri/texpaint/`](src-tauri/texpaint/): Fill a part, picking and the ray-cast bounding volume
hierarchy) is ported from [Material Painter](https://github.com/alla2001/material-painter) by alla2001, under the GNU GPL
version 3 or later. Thank you!

<p align="center">🚧 <i>Still building. Thanks for stopping by!</i> 🚧</p>
