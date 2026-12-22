// Generate webfont archive. No file system or other node.js specific
// dependencies here, because this code works both on server and in browser.
//
'use strict';


const _           = require('lodash');
const ttf2eot     = require('ttf2eot');
const ttf2woff    = require('ttf2woff');
const wawoff2     = require('wawoff2');
const svg2ttf     = require('svg2ttf');
const b64         = require('base64-js');
const JSZip       = require('jszip');
const ejs         = require('ejs');
const outputNames = require('./templates');


const SVG_FONT_TEMPLATE = 'font/svg.ejs';


// Create builder
//
// - sources (Object): content of template files, `{ file name => text }`
//
// Returns `async build(options) -> Uint8Array` function. Options:
//
// - builderConfig (Object) - result of `./config.js`
// - clientConfig (Object)  - original config, to put into archive
// - dirname (String)       - root folder name in archive
// - hint (Function)        - optional, `async (ttf) -> ttf`
//
module.exports = function createBuilder(sources) {
  const templates = _.mapValues(sources, (text, name) => (
    /\.ejs$/.test(name) ? ejs.compile(text) : () => text
  ));


  return async function build({ builderConfig, clientConfig, dirname, hint }) {
    let fontname = builderConfig.font.fontname;
    let files = {};

    let svg = templates[SVG_FONT_TEMPLATE](builderConfig);
    let ttf = new Uint8Array(svg2ttf(svg, { copyright: builderConfig.font.copyright }).buffer);

    // KLUDGE :)
    // Don't allow hinting if font has "strange" glyphs.
    // That's useless anyway, and can hang ttfautohint < 1.0
    let max_segments = _.maxBy(builderConfig.glyphs, glyph => glyph.segments).segments;

    if (hint && builderConfig.hinting && max_segments <= 500) {
      ttf = await hint(ttf);
    }

    let woff = ttf2woff(ttf);

    files['config.json'] = JSON.stringify(clientConfig, null, '  ');
    files[`font/${fontname}.svg`]   = svg;
    files[`font/${fontname}.ttf`]   = ttf;
    files[`font/${fontname}.eot`]   = ttf2eot(ttf);
    files[`font/${fontname}.woff`]  = woff;
    files[`font/${fontname}.woff2`] = await wawoff2.compress(ttf);

    for (let [ inputName, outputName ] of Object.entries(outputNames)) {
      // don't create license file when no copyright data exists
      if (outputName === 'LICENSE.txt' && !builderConfig.fonts_list.length) continue;

      files[outputName.replace('${FONTNAME}', fontname)] = templates[inputName](builderConfig)
        .replace('%WOFF64%', () => b64.fromByteArray(woff))
        .replace('%TTF64%', () => b64.fromByteArray(ttf));
    }

    let zip = new JSZip();
    let folder = zip.folder(dirname);

    for (let [ name, data ] of Object.entries(files)) folder.file(name, data);

    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  };
};

module.exports.templateFiles = [ SVG_FONT_TEMPLATE, ...Object.keys(outputNames) ];
