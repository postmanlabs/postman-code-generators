var runNewmanTest = require('../../../../test/codegen/newman/newmanTestUtil').runNewmanTest,
  convert = require('../../lib/index').convert;

describe('Convert for different types of request', function () {
  var testConfig = {
      headerSnippet: [
        'var { JSDOM } = require(\'jsdom\');',
        'var XMLHttpRequest = require(\'xmlhttprequest\').XMLHttpRequest;',
        'var $ = require(\'jquery\')(new JSDOM(\'\').window);',
        '$.ajaxSettings.xhr = function () { return new XMLHttpRequest(); };',
        'console.log = function (response) {',
        '  process.stdout.write(typeof response === \'string\' ? response : JSON.stringify(response));',
        '};',
        ''
      ].join('\n'),
      compileScript: null,
      runScript: 'node snippet.js',
      fileName: 'snippet.js',
      skipCollections: ['redirectCollection', 'formdataCollection', 'formdataFileCollection', 'emptyFormdataCollection',
        'unsupportedMethods']
    },
    options = {};
  runNewmanTest(convert, options, testConfig);
});
