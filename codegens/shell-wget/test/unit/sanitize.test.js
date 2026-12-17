var expect = require('chai').expect,
  sanitize = require('../../lib/util/sanitize').sanitize;

describe('Shell-wget sanitize', function () {
  it('should close and reopen the single-quoted string for a quote in formdata values', function () {
    expect(sanitize('x\' ; echo PWNED ; \'', 'formdata')).to.equal('x\'\\\'\' ; echo PWNED ; \'\\\'\'');
  });

  it('should close and reopen the single-quoted string for a quote in the default case', function () {
    expect(sanitize('it\'s', 'other')).to.equal('it\'\\\'\'s');
  });
});
