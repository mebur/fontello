// Web Worker, builds fonts right in browser (for static site).
//
// `FONT_BUILDER_DATA` is injected by `cli/static.js`:
//
// - templates - content of archive templates
// - glyphs    - `{ fontname => url }`, files with glyph images of embedded fonts
//
/* global self, FONT_BUILDER_DATA */
'use strict';


const _             = require('lodash');
const validator     = require('is-my-json-valid');
const config_schema = require('../../server/fontello/font/_lib/config_schema');
const fontConfig    = require('./config');
const createBuilder = require('./index');


const build     = createBuilder(FONT_BUILDER_DATA.templates);
const cfg_check = validator(config_schema, { verbose: true });


const loadFont = _.memoize(async function (name) {
  try {
    let response = await fetch(FONT_BUILDER_DATA.glyphs[name]);

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    return await response.json();
  } catch (err) {
    // allow to retry
    loadFont.cache.delete(name);
    throw new Error(`Can't load glyphs of "${name}" (${err.message})`);
  }
});


async function getArchiveName(config) {
  let data = new TextEncoder().encode(JSON.stringify(config));
  let hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));

  return 'fontello-' + Array.from(hash.slice(0, 4), b => b.toString(16).padStart(2, '0')).join('');
}


async function run(config) {
  if (!cfg_check(config)) {
    throw new Error('Invalid config format: ' +
      cfg_check.errors.map(e => `${e.field} ${e.message}`).join(', '));
  }

  // Load only fonts, really used in config
  let names = _.uniq(_.map(config.glyphs, 'src')).filter(name => _.has(FONT_BUILDER_DATA.glyphs, name));
  let fontConfigs = { uids: {}, fonts: {}, metas: {} };

  for (let data of await Promise.all(names.map(loadFont))) {
    Object.assign(fontConfigs.uids, data.uids);
    Object.assign(fontConfigs.fonts, data.fonts);
    Object.assign(fontConfigs.metas, data.metas);
  }

  let dirname = await getArchiveName(config);
  let builderConfig = fontConfig(config, fontConfigs);

  if (!builderConfig) throw new Error('No glyphs selected');

  // `ttfautohint` is a native utility, so no hinting here
  let data = await build({ builderConfig, clientConfig: config, dirname });

  return { name: dirname + '.zip', data };
}


self.onmessage = async function ({ data: { id, config } }) {
  try {
    self.postMessage({ id, result: await run(config) });
  } catch (err) {
    self.postMessage({ id, error: err.message || String(err) });
  }
};
