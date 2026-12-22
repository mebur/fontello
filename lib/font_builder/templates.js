// Templates, used to build files in font archive. Maps source file
// (in `support/font-templates`) to destination in archive.
//
'use strict';


module.exports = {
  'demo.ejs':              'demo.html',
  'css/css.ejs':           'css/${FONTNAME}.css',
  'css/css-ie7.ejs':       'css/${FONTNAME}-ie7.css',
  'css/css-codes.ejs':     'css/${FONTNAME}-codes.css',
  'css/css-ie7-codes.ejs': 'css/${FONTNAME}-ie7-codes.css',
  'css/css-embedded.ejs':  'css/${FONTNAME}-embedded.css',
  'LICENSE.ejs':           'LICENSE.txt',
  'css/animation.css':     'css/animation.css',
  'README.txt':            'README.txt'
};
