const expect = require('chai').expect,
  { Request } = require('postman-collection/lib/collection/request'),
  { convert, getOptions } = require('../../index'),
  { toDelphiString } = require('../../lib/util'),

  URL = 'https://postman-echo.com/request',
  jsonRequest = {
    url: URL,
    method: 'POST',
    header: [{ key: 'Content-Type', value: 'application/json' }],
    body: { mode: 'raw', raw: '{"a":"it\'s"}' }
  },
  formRequest = {
    url: URL,
    method: 'POST',
    body: {
      mode: 'formdata',
      formdata: [
        { key: 'text', value: 'value', type: 'text' },
        { key: 'disabled', value: 'x', type: 'text', disabled: true },
        { key: 'file', type: 'file', src: ['/tmp/1.txt'] }
      ]
    }
  },
  repeatedRequest = {
    url: URL,
    method: 'POST',
    body: { mode: 'urlencoded', urlencoded: [{ key: 'a', value: '1 &' }, { key: 'a', value: '2' }] }
  },
  multipartRequests = [
    {
      name: 'repeated names',
      formdata: [{ key: 'f', type: 'file', src: ['/tmp/1.txt', '/tmp/2.txt'] }],
      lines: ['LForm.AddFile(\'f\', \'/tmp/1.txt\');', 'LForm.AddFile(\'f\', \'/tmp/2.txt\');']
    },
    {
      name: 'a single text field',
      formdata: [{ key: 'a', type: 'text', value: '1' }],
      lines: ['LForm.AddField(\'a\', \'1\');']
    },
    {
      name: 'fields with content type',
      formdata: [{ key: 'a', type: 'text', value: '{}', contentType: 'application/json' }],
      lines: ['LForm.AddField(\'a\', \'{}\', \'application/json\');']
    }
  ].map(({ name, formdata, lines }) => {
    return { name, lines, request: { url: URL, method: 'POST', body: { mode: 'formdata', formdata: formdata } } };
  });

/**
 * Converts a request definition and returns the snippet
 *
 * @param {Object} definition - request definition
 * @param {Object} options - codegen options
 * @returns {String}
 */
function snippetOf (definition, options) {
  let result;

  convert(new Request(definition), options || {}, function (error, snippet) {
    expect(error).to.be.null;
    result = snippet;
  });
  return result;
}

describe('delphi-restclient converter', function () {
  it('should throw an error when callback is not a function', function () {
    expect(function () { convert({}, {}); }).to.throw('callback is not valid function');
  });

  it('should return the options', function () {
    expect(getOptions()).to.be.an('array').that.is.not.empty;
  });

  it('should generate a complete program when includeBoilerplate is true', function () {
    const snippet = snippetOf({ url: URL }, { includeBoilerplate: true });

    expect(snippet).to.match(/^program PostmanRequest;/);
    expect(snippet).to.include('System.SysUtils');
    expect(snippet).to.match(/end\.$/);
  });

  it('should use the indentation options', function () {
    expect(snippetOf({ url: URL }, { indentType: 'Tab', indentCount: 1 })).to.include('\n\tLResponse');
  });

  it('should not encode header values and should join repeated headers', function () {
    const snippet = snippetOf({
      url: URL,
      header: [
        { key: 'Authorization', value: 'Bearer a+/=' },
        { key: 'X-A', value: '1' },
        { key: 'x-a', value: '2' },
        { key: 'X-Off', value: '3', disabled: true }
      ]
    });

    expect(snippet).to.match(/'Authorization', 'Bearer a\+\/=',.*\[poDoNotEncode\]/);
    expect(snippet).to.include('\'X-A\', \'1, 2\'');
    expect(snippet).to.not.include('X-Off');
  });

  it('should send graphql bodies as JSON', function () {
    expect(snippetOf({
      url: URL,
      method: 'POST',
      body: { mode: 'graphql', graphql: { query: '{ a }', variables: '{"b":1}' } }
    })).to.include('\'{"query":"{ a }","variables":{"b":1}}\'');
  });

  it('should send binary files as a stream', function () {
    const snippet = snippetOf({ url: URL, method: 'POST', body: { mode: 'file', file: { src: '/tmp/a.bin' } } });

    expect(snippet).to.include('TFileStream.Create(\'/tmp/a.bin\', fmOpenRead or fmShareDenyWrite)');
    expect(snippet).to.include('System.Classes');
  });

  it('should disable redirects when followRedirect is false', function () {
    expect(snippetOf({ url: URL }, { followRedirect: false })).to.include('LClient.HandleRedirects := False;');
    expect(snippetOf({ url: URL })).to.not.include('HandleRedirects');
  });

  it('should use rm constants for the methods', function () {
    ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].forEach((method) => {
      expect(snippetOf({ url: URL, method: method })).to.include(`LRequest.Method := rm${method};`);
    });
  });

  it('should explain that other methods are not supported', function () {
    expect(snippetOf({ url: URL, method: 'HEAD' })).to.match(/^\/\/ TRESTRequest supports only/);
  });

  it('should add raw bodies with the content type constant', function () {
    const snippet = snippetOf(jsonRequest);

    expect(snippet).to.include('LRequest.AddBody(\'{"a":"it\'\'s"}\', ctAPPLICATION_JSON);');
    expect(snippet).to.not.include('Content-Type');
  });

  it('should keep the Content-Type header when there is no constant for it', function () {
    const snippet = snippetOf({
      url: URL,
      method: 'POST',
      header: [{ key: 'Content-Type', value: 'application/vnd.api+json' }],
      body: { mode: 'raw', raw: '{}' }
    });

    expect(snippet).to.include(
      'AddParameter(\'Content-Type\', \'application/vnd.api+json\', pkHTTPHEADER, [poDoNotEncode]);');
    expect(snippet).to.include('LRequest.AddBody(\'{}\', ctTEXT_PLAIN);');
  });

  it('should add urlencoded fields', function () {
    expect(snippetOf({
      url: URL, method: 'POST', body: { mode: 'urlencoded', urlencoded: [{ key: 'a', value: '1' }] }
    })).to.include('LRequest.AddParameter(\'a\', \'1\', pkGETorPOST);');
  });

  it('should send repeated urlencoded fields as a string', function () {
    const snippet = snippetOf(repeatedRequest);

    expect(snippet).to.include('\'application/x-www-form-urlencoded\', pkHTTPHEADER');
    expect(snippet).to.include('LRequest.AddBody(\'a=1%20%26&a=2\', ctTEXT_PLAIN);');
  });

  it('should add form fields and files', function () {
    const snippet = snippetOf(formRequest);

    expect(snippet).to.include('LRequest.AddParameter(\'text\', \'value\', pkREQUESTBODY);');
    expect(snippet).to.include('LRequest.AddFile(\'file\', \'/tmp/1.txt\');');
    expect(snippet).to.not.include('disabled');
    expect(snippet).to.not.include('LForm');
  });

  multipartRequests.forEach(({ name, request, lines }) => {
    it(`should use TMultipartFormData for ${name}`, function () {
      const snippet = snippetOf(request);

      lines.forEach((line) => { expect(snippet).to.include(line); });
      expect(snippet).to.include('LForm.MimeTypeHeader, pkHTTPHEADER');
      expect(snippet).to.include('LForm.Free;');
    });
  });

  it('should set the timeout', function () {
    expect(snippetOf({ url: URL }, { requestTimeout: 500 })).to.include('LRequest.Timeout := 500;');
  });

  describe('toDelphiString', function () {
    it('should escape quotes and control characters', function () {
      expect(toDelphiString('it\'s')).to.equal('\'it\'\'s\'');
      expect(toDelphiString('a\r\nb\tc')).to.equal('\'a\'#13#10 +\n\'b\'#9\'c\'');
      expect(toDelphiString('')).to.equal('\'\'');
      expect(toDelphiString(null)).to.equal('\'\'');
    });

    it('should trim the value', function () {
      expect(toDelphiString('  a  ', true)).to.equal('\'a\'');
    });

    it('should split literals with more than 200 characters', function () {
      const lines = toDelphiString('a'.repeat(450)).split(' +\n');

      expect(lines).to.have.lengthOf(3);
      lines.forEach((line) => { expect(line.length).to.be.at.most(202); });
    });
  });
});
