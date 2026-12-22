'use strict';


const assert  = require('assert');
const flatten = require('../../client/fontello/app/import/_svg_image_flatten');


describe('SVG image import', function () {

  it('should use viewBox when size is not set', function () {
    let result = flatten('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"><path d="M1 2h3z"/></svg>');

    assert.strictEqual(result.error, null);
    assert.strictEqual(result.d, 'M1 2h3z');
    assert.strictEqual(result.width, 24);
    assert.strictEqual(result.height, 12);
    assert.strictEqual(result.guaranteed, true);
  });


  it('should apply transforms and report skipped tags', function () {
    let result = flatten(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">' +
      '<g transform="translate(5 5)"><path d="M1 2h3z"/></g><rect/></svg>'
    );

    assert.strictEqual(result.error, null);
    assert.strictEqual(result.d, 'M6 7h3z');
    assert.deepStrictEqual(result.ignoredTags, [ 'rect' ]);
  });


  it('should return error on broken file', function () {
    assert.ok(flatten('<svg viewBox="0 0 24 24"><path d="M1 1"').error);
    assert.ok(flatten('not svg').error);
  });
});
