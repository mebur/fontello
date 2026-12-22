// Generate font from config & start download.
//
// Static site does everything in browser (see `lib/font_builder`), and normal
// one asks server.
//
'use strict';


const deflate = require('pako/lib/deflate');


let worker;
let last_id = 0;
let pending = {};


function rejectAll(message) {
  Object.values(pending).forEach(({ reject }) => reject(new Error(message)));
  pending = {};
  // Force to create new one on next attempt
  worker.terminate();
  worker = null;
}


function buildInBrowser(config) {
  if (!worker) {
    worker = new Worker(N.runtime.static_builder);

    worker.onmessage = ({ data: { id, result, error } }) => {
      if (!pending[id]) return;

      if (error) pending[id].reject(new Error(error));
      else pending[id].resolve(result);

      delete pending[id];
    };

    worker.onerror = () => rejectAll('Font builder crashed');
  }

  return new Promise((resolve, reject) => {
    let id = ++last_id;

    pending[id] = { resolve, reject };
    worker.postMessage({ id, config });
  });
}


function saveFile({ name, data }) {
  let url = URL.createObjectURL(new Blob([ data ], { type: 'application/zip' }));

  $('<a></a>').attr({ href: url, download: name }).get(0).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}


function buildOnServer(config) {
  let rpc_params = {
    config: new Blob(
      [ deflate.gzip(JSON.stringify(config)) ],
      { type: 'application/octet-stream' }
    )
  };

  return N.io.rpc('fontello.font.generate', rpc_params).then(res => {
    // inject download url via iframe to start download
    let id = res.id;  // generated file id
    let url = N.router.linkTo('fontello.font.download', { id });

    $('iframe#' + id).remove();
    $('<iframe></iframe>')
      .attr({ id, src: url })
      .css('display', 'none')
      .appendTo(window.document.body);
  });
}


N.wire.on('app.build_font', function build_font(config) {
  if (!N.runtime.static_builder) return buildOnServer(config);

  return buildInBrowser(config).then(saveFile).catch(err => {
    N.wire.emit('notify', $('<div></div>').text(t('@fontello.app.build_error', { error: err.message })).html());
  });
});
