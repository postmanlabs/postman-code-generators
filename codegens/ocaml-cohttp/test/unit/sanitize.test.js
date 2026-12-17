var expect = require('chai').expect,
  sanitize = require('../../lib/util').sanitize;

describe('ocaml-cohttp sanitize', function () {
  it('should escape the backslash before the quote so a value cannot end the string early', function () {
    expect(sanitize('a\\"b', 'url')).to.equal('a\\\\\\"b');
  });
});
