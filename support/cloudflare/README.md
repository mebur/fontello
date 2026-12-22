# Static site on Cloudflare

The static version needs no server: the whole site is a folder with files, and
fonts are generated in browser. It fits into the free plan of Cloudflare Workers
(static assets), there is no worker script at all.

```sh
npm install
npm run build:static   # writes site to ./dist
npx wrangler dev       # check locally
npx wrangler deploy
```

To deploy on every push, connect the repository in Cloudflare dashboard
(Workers & Pages) with build command `npm run build:static` and deploy command
`npx wrangler deploy`.

## Differences from the server version

- No hinting: `ttfautohint` is a native utility. The `hinting` flag is kept in
  `config.json`, but has no effect.
- No developers API (`POST /`, `/{sid}`, `/{sid}/get`), so CLI tools like
  `fontello-cli` can't use this site. Import and export of `config.json` work.

Both are still available if you run `./server.js`.
