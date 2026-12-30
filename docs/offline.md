# Offline

`public/sw.js` keeps the built game, every build in a store of its own (`xeno-build-…`), and notes in `xeno-notes` which one is on. The page comes from the network whenever there is one, files with a hash in their name from the stores. The build writes the names of all files into the page (`files` in `vite.config.ts`); a new build is only switched on when all of them are there and checked, and whatever fails before that removes only the new one. After three seconds of waiting the stored version starts and the new one is used at the next start.

- `keepOffline` tells the worker how the page has started: `ok` with the first picture, `failed` when it broke before, `blocked` without WebGL. The build before stays until `ok` and while a page runs on it.
- A build that was opened and never said `ok` makes way for the one before at the next start and is left alone for an hour. A late `ok` puts it back.
- It goes back only to a build that reads the same saves: raise `<meta name="saves">` in `index.html` together with `Run.v`.
- Workers of older builds read the same page, so the list in `files` stays a plain list of names.
- Three.js and `postprocessing` are a file of their own (`engine`, `vite.config.ts`), so a new version of the game does not load them again. `n8ao` loads only when the high quality asks for it (`loadOcclusion` in `render/stage.ts`); the picture goes on without it until then. The worker stores both like every other file.
- Development has no worker. After changing any of it run `offline.ts`.
