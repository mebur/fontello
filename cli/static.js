// Build static version of the site into `dist/`. It needs no server at all:
// fonts are generated in browser, see `lib/font_builder/browser_worker.js`
//

'use strict';


const _          = require('lodash');
const browserify = require('browserify');
const babelify   = require('babelify');
const crypto     = require('crypto');
const fs         = require('fs');
const net        = require('net');
const path       = require('path');
const stream     = require('stream');
const terser     = require('terser');


////////////////////////////////////////////////////////////////////////////////


module.exports.parserParameters = {
  add_help:     true,
  help:         'build static site',
  description:  'Build static site into `dist` folder'
};


module.exports.commandLineArguments = [];


function write(filename, data) {
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  fs.writeFileSync(filename, data);
}


// Write file with content hash in its name, return the name
//
function writeHashed(dir, name, data) {
  let { name: base, ext } = path.parse(name);
  let hash = crypto.createHash('sha256').update(data).digest('hex').slice(0, 16);
  let result = `${base}-${hash}${ext}`;

  write(path.join(dir, result), data);
  return result;
}


// Split embedded fonts data to separate files, to not load all glyphs at once
//
function writeGlyphs(dir) {
  const { uids, fonts, metas } = require('../lib/embedded_fonts/server_config');

  let glyphs = _.groupBy(Object.keys(uids), uid => uids[uid].fontname);

  return _.mapValues(glyphs, (list, name) => '/builder/' + writeHashed(dir, `${name}.json`, JSON.stringify({
    // drop fields, not used by builder
    uids:  _.mapValues(_.pick(uids, list), g => _.pick(g, [ 'css', 'css-ext', 'code', 'fontname', 'svg' ])),
    fonts: _.pick(fonts, name),
    metas: _.pick(metas, name)
  })));
}


// `wawoff2` binding does `module.exports` in node.js only, add it for browser
//
function exportWoff2Encoder(file) {
  return new stream.Transform({
    transform(chunk, encoding, callback) { callback(null, chunk); },
    flush(callback) {
      if (/wawoff2[\\/]build[\\/]compress_binding\.js$/.test(file)) this.push('\n;module.exports = Module;\n');
      callback();
    }
  });
}


async function writeWorker(dir) {
  let data = {
    templates: require('../lib/font_builder/read_templates')(),
    glyphs:    writeGlyphs(dir)
  };

  let b = browserify(require.resolve('../lib/font_builder/browser_worker.js'), {
    // `buffer` from browserify is too old, `ttf2eot` needs `readUint16BE` & co
    builtins: Object.assign({}, require('browserify/lib/builtins'), { buffer: require.resolve('buffer/') })
  });

  b.transform(exportWoff2Encoder, { global: true });
  b.transform(babelify.configure({ presets: [ '@babel/preset-env' ] }), { global: true });

  let source = await new Promise((resolve, reject) => {
    b.bundle((err, result) => (err ? reject(err) : resolve(String(result))));
  });

  let { code } = await terser.minify(`var FONT_BUILDER_DATA=${JSON.stringify(data)};\n${source}`, { compress: false });

  return '/builder/' + writeHashed(dir, 'worker.js', code);
}


function getFreePort() {
  return new Promise((resolve, reject) => {
    let server = net.createServer();

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      let { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}


async function get(url) {
  let response = await fetch(url);

  if (!response.ok) throw new Error(`Can't get ${url}: HTTP ${response.status}`);

  return Buffer.from(await response.arrayBuffer());
}


module.exports.run = async function (N/*, args*/) {
  let root = N.mainApp.root;
  let dist = path.join(root, 'dist');

  await N.wire.emit('init:models', N);
  await N.wire.emit('init:bundle', N);

  fs.rmSync(dist, { recursive: true, force: true });

  let worker_url = await writeWorker(path.join(dist, 'builder'));

  N.wire.before('server_chain:http:fontello.app', function set_static_mode(env) {
    env.runtime.static_builder = worker_url;
  });

  // Start real server for a moment, to get exactly the same pages
  let port = await getFreePort();
  let base = `http://127.0.0.1:${port}`;

  N.config.bind = { default: { listen: { address: '127.0.0.1', port }, mount: '//*' } };
  await N.wire.emit('init:services', N);

  let html = String(await get(base + '/'));

  // Everything mentioned in html + everything mentioned in css
  let assets = new Set(html.match(/\/assets\/[\w.-]+/g));

  for (let url of assets) {
    let data = await get(base + url);

    if (/\.css$/.test(url)) {
      for (let link of String(data).match(/\/assets\/[\w.-]+/g) || []) assets.add(link);
    }

    // Source maps are not published
    if (/\.(css|js)$/.test(url)) {
      data = String(data).replace(/\n?(\/\/|\/\*)# sourceMappingURL=\S+( \*\/)?\s*$/, '\n');
    }

    write(path.join(dist, url), data);
  }

  write(path.join(dist, 'index.html'), html);
  write(path.join(dist, 'robots.txt'), 'User-Agent: *\nAllow: /\n');

  fs.cpSync(path.join(root, 'root'), dist, { recursive: true });
  fs.cpSync(path.join(root, 'support/cloudflare/_headers'), path.join(dist, '_headers'));

  /* eslint-disable no-console */
  console.log(`Static site is ready: ${dist}`);

  await N.wire.emit('exit.shutdown');
};
