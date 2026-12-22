// Working procedure for the font builder queue.
//
'use strict';


const promisify     = require('util').promisify;
const path          = require('path');
const fs            = require('fs');
const { rimraf }    = require('rimraf');
const { mkdirp }    = require('mkdirp');
const createBuilder = require('../../../../lib/font_builder');
const readTemplates = require('../../../../lib/font_builder/read_templates');

const read          = promisify(fs.readFile);
const write         = promisify(fs.writeFile);
const execFile      = promisify(require('child_process').execFile);

const build         = createBuilder(readTemplates());


// Autohint TTF with external utility
//
async function autohint(ttf, taskInfo) {
  let src = path.join(taskInfo.tmpDir, 'unhinted.ttf');
  let dst = path.join(taskInfo.tmpDir, 'hinted.ttf');

  await rimraf(taskInfo.tmpDir);
  await mkdirp(taskInfo.tmpDir);

  try {
    await write(src, ttf);
    await execFile('ttfautohint', [
      '--no-info',
      '--symbol',
      // temporary workaround for #464
      // https://github.com/fontello/fontello/issues/464#issuecomment-202244651
      '--fallback-script=latn',
      src,
      dst
    ], { cwd: taskInfo.cwdDir });

    return new Uint8Array(await read(dst));
  } finally {
    await rimraf(taskInfo.tmpDir);
  }
}


module.exports = async function fontWorker(taskInfo) {
  let logPrefix = '[font::' + taskInfo.fontId + ']';
  let timeStart = Date.now();

  taskInfo.logger.info(`${logPrefix} Start generation: ${JSON.stringify(taskInfo.clientConfig)}`);

  let zipData = Buffer.from(await build({
    builderConfig: taskInfo.builderConfig,
    clientConfig:  taskInfo.clientConfig,
    dirname:       path.basename(taskInfo.tmpDir),
    hint:          ttf => autohint(ttf, taskInfo)
  }));

  // Done.
  //
  let timeEnd = Date.now();

  taskInfo.logger.info(`${logPrefix} Generated in ${(timeEnd - timeStart) / 1000} ` +
                       `(real: ${(timeEnd - taskInfo.timestamp) / 1000})`);

  return zipData;
};
