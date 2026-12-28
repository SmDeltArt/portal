# SmΔrt Collection Portal

- Work within this Portal checkout. The single source of truth for app routes, media and button IDs is `config/smart-collection-linked-data.json`.
- Preserve the application structure and vanilla ES6/Manager-class architecture. Reuse existing modules and avoid unnecessary libraries.
- Use `assets/smrt-panels-support-v003.glb` as the active GLB. Change the model and registry together, keeping exact object names in sync.
- Keep the reviewed public `W1-widgets/clipboard/` bundle and its integrity manifest consistent. Use the external Widgets source and `tools/build-clipboard.mjs` for regeneration, not a duplicate W1 tree.
- Keep API Settings restricted to the public personal-key/local-model edition. Never include API keys, proxy tokens, Vault data or private workspace files.
- CAD-DELTAI and topic.earth are separate projects; link to them instead of merging them into the Portal.
- User docs are in `doc/`; local development notes belong in `.doc/`. Review changes to which files are served before deploying.
- Run `npm test` and `npm run lint` before proposing a release. Obtain approval before committing, pushing or publishing production.
