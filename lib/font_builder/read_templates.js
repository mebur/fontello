// Load templates from disk (node.js only)
//
'use strict';


const fs   = require('fs');
const path = require('path');

const { templateFiles } = require('./index');

const TEMPLATES_DIR = path.join(__dirname, '../../support/font-templates');


module.exports = function read_templates() {
  let result = {};

  for (let name of templateFiles) {
    result[name] = fs.readFileSync(path.join(TEMPLATES_DIR, name), 'utf8');
  }

  return result;
};
