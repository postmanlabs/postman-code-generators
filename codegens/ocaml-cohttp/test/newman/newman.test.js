var runNewmanTest = require('../../../../test/codegen/newman/newmanTestUtil').runNewmanTest,
  convert = require('../../lib/index').convert;

describe('Convert for different types of request', function () {
  var opamEnv = 'eval "$(opam env --switch=ci --set-switch)" && ',
    testConfig = {
      compileScript: opamEnv + 'ocamlfind ocamlopt -thread -package cohttp-lwt-unix,lwt_ssl -linkpkg main.ml -o main',
      runScript: opamEnv + './main',
      fileName: 'main.ml',
      skipCollections: ['redirectCollection', 'formdataFileCollection', 'unsupportedMethods']
    },
    options = {};
  runNewmanTest(convert, options, testConfig);
});
