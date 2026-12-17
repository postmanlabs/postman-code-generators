var expect = require('chai').expect,
  sanitize = require('../../lib/util/sanitize').sanitize;

describe('Ruby sanitize', function () {
  it('should keep #{} literal in double-quoted header values even after a backslash', function () {
    expect(sanitize('a\\#{x}"', 'header')).to.equal('a\\\\\\#{x}\\"');
  });

  it('should escape only backslash and single quote in single-quoted formdata values', function () {
    expect(sanitize('it\'s \\ #$!`', 'formdata')).to.equal('it\\\'s \\\\ #$!`');
  });

  it('should keep #{} literal in raw bodies without doubling the JSON backslash', function () {
    expect(sanitize('\\#{x}', 'raw')).to.equal('"\\\\\\#{x}"');
  });

  it('should url-encode the original value without adding interpolation escapes', function () {
    expect(sanitize('a#b$c', 'urlencoded')).to.equal('a%23b%24c');
  });
});
