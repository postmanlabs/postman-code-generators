var expect = require('chai').expect,
  { Request } = require('postman-collection/lib/collection/request'),
  { Url } = require('postman-collection/lib/collection/url'),
  convert = require('../../index').convert,
  getUrlStringfromUrlObject = require('../../lib/util').getUrlStringfromUrlObject;

describe('Golang convert function', function () {
  describe('Convert function', function () {
    var request, options;

    it('should return snippet without errors when request object has no body property', function () {
      request = new Request({
        'method': 'GET',
        'header': [],
        'url': {
          'raw': 'https://google.com',
          'protocol': 'https',
          'host': [
            'google',
            'com'
          ]
        }
      });
      options = {
        longFormat: false
      };
      convert(request, options, function (error, snippet) {
        if (error) {
          expect.fail(null, null, error);
        }
        expect(snippet).to.be.a('string');
        expect(snippet).to.include('url := "https://google.com"');
        expect(snippet).to.include('method := "GET"');
      });
    });

    it('should parse headers with string value properly', function () {
      request = new Request({
        'method': 'POST',
        'header': [
          {
            'key': 'foo',
            'value': 'W/"1234"'
          },
          {
            'key': 'foz',
            'value': 'W/\'qw\''
          }
        ],
        'body': {
          'mode': 'raw',
          'raw': ''
        }
      });
      options = {
        indentType: 'Tab',
        indentCount: 1
      };

      convert(request, options, function (error, snippet) {
        if (error) {
          expect.fail(null, null, error);
        }
        expect(snippet).to.be.a('string');
        expect(snippet).to.include('req.Header["foo"] = append(req.Header["foo"], "W/\\"1234\\"")');
        expect(snippet).to.include('req.Header["foz"] = append(req.Header["foz"], "W/\'qw\'")');
      });
    });

    it('should preserve header casing and repeated values', function () {
      var request = new Request({
        method: 'GET',
        url: 'https://example.com',
        header: [
          { key: 'SOAPAction', value: 'first' },
          { key: 'SOAPAction', value: 'second' },
          { key: 'X-Custom-ID', value: 'ignored', disabled: true }
        ]
      });

      convert(request, {}, function (error, snippet) {
        expect(error).to.not.exist;
        expect(snippet).to.include('req.Header["SOAPAction"] = append(req.Header["SOAPAction"], "first")');
        expect(snippet).to.include('req.Header["SOAPAction"] = append(req.Header["SOAPAction"], "second")');
        expect(snippet).to.not.include('X-Custom-ID');
      });
    });

    it('should add content type if formdata field contains a content-type', function () {
      request = new Request({
        'method': 'POST',
        'body': {
          'mode': 'formdata',
          'formdata': [
            {
              'key': 'json',
              'value': '{"hello": "world"}',
              'contentType': 'application/json',
              'type': 'text'
            }
          ]
        },
        'url': {
          'raw': 'http://postman-echo.com/post',
          'host': [
            'postman-echo',
            'com'
          ],
          'path': [
            'post'
          ]
        }
      });

      convert(request, {}, function (error, snippet) {
        if (error) {
          expect.fail(null, null, error);
        }
        expect(snippet).to.be.a('string');
        expect(snippet).to.contain('mimeHeader1 := make(map[string][]string)');
        expect(snippet).to.contain('mimeHeader1["Content-Disposition"] = append(mimeHeader1["Content-Disposition"], "form-data; name=\\"json\\"")'); // eslint-disable-line max-len
        expect(snippet).to.contain('mimeHeader1["Content-Type"] = append(mimeHeader1["Content-Type"], "application/json")'); // eslint-disable-line max-len
        expect(snippet).to.contain('fieldWriter1, _ := writer.CreatePart(mimeHeader1)');
        expect(snippet).to.contain('fieldWriter1.Write([]byte("{\\"hello\\": \\"world\\"}"))');
      });
    });

    it('should add time converted to seconds when input is taken in milliseconds ', function () {
      request = new Request({
        'method': 'GET',
        'header': [],
        'url': {
          'raw': 'https://google.com',
          'protocol': 'https',
          'host': [
            'google',
            'com'
          ]
        }
      });
      options = {
        requestTimeout: 3
      };
      convert(request, options, function (error, snippet) {
        if (error) {
          expect.fail(null, null, error);
        }
        expect(snippet).to.be.a('string');
        expect(snippet).to.include('timeout := time.Duration(0.003 * time.Second)');
      });
    });

    it('should trim header keys and not trim header values', function () {
      var request = new Request({
        'method': 'GET',
        'header': [
          {
            'key': '  key_containing_whitespaces  ',
            'value': '  value_containing_whitespaces  '
          }
        ],
        'url': {
          'raw': 'https://google.com',
          'protocol': 'https',
          'host': [
            'google',
            'com'
          ]
        }
      });
      convert(request, {}, function (error, snippet) {
        if (error) {
          expect.fail(null, null, error);
        }
        expect(snippet).to.be.a('string');
        expect(snippet).to.include('req.Header["key_containing_whitespaces"] = ' +
          'append(req.Header["key_containing_whitespaces"], "  value_containing_whitespaces  ")');
      });
    });

    it('should generate snippets for no files in form data', function () {
      var request = new Request({
        'method': 'POST',
        'header': [],
        'body': {
          'mode': 'formdata',
          'formdata': [
            {
              'key': 'no file',
              'value': '',
              'type': 'file',
              'src': []
            },
            {
              'key': 'no src',
              'value': '',
              'type': 'file'
            },
            {
              'key': 'invalid src',
              'value': '',
              'type': 'file',
              'src': {}
            }
          ]
        },
        'url': {
          'raw': 'https://postman-echo.com/post',
          'protocol': 'https',
          'host': [
            'postman-echo',
            'com'
          ],
          'path': [
            'post'
          ]
        }
      });
      convert(request, {}, function (error, snippet) {
        if (error) {
          expect.fail(null, null, error);
        }
        expect(snippet).to.be.a('string');
        expect(snippet).to.include('writer.CreateFormFile("no file",filepath.Base("/path/to/file"))');
        expect(snippet).to.include('writer.CreateFormFile("no src",filepath.Base("/path/to/file"))');
        expect(snippet).to.include('writer.CreateFormFile("invalid src",filepath.Base("/path/to/file"))');
      });
    });

    it('should add error handling code everytime an error is possible', function () {
      var requests = [];
      requests.push(new Request({
        'method': 'GET',
        'header': [
          {
            'key': 'foo',
            'value': 'bar'
          }
        ],
        'url': {
          'raw': 'https://example.com',
          'protocol': 'http',
          'host': [
            'example',
            'com'
          ]
        }
      }));
      requests.push(new Request({
        'method': 'POST',
        'header': [],
        'body': {
          'mode': 'raw',
          'raw': 'hello world'
        },
        'url': {
          'raw': 'https://postman-echo.com/post',
          'protocol': 'https',
          'host': [
            'postman-echo',
            'com'
          ],
          'path': [
            'post'
          ]
        }
      }));
      requests.forEach(function (request) {
        convert(request, {}, function (error, snippet) {
          if (error) {
            expect.fail(null, null, error);
          }
          expect(snippet).to.be.a('string');
          expect(snippet.match('err := ').length).to.be.equal(snippet.match('if err != nil {').length);
        });
      });
    });

    it('should not encode unresolved query params and ' +
    'encode every other query param, both present together', function () {
      let rawUrl = 'https://postman-echo.com/get?key1={{value}}&key2=\'a b+c\'',
        urlObject = new Url(rawUrl),
        outputUrlString = getUrlStringfromUrlObject(urlObject);
      expect(outputUrlString).to.not.include('key1=%7B%7Bvalue%7B%7B');
      expect(outputUrlString).to.not.include('key2=\'a b+c\'');
      expect(outputUrlString).to.equal('https://postman-echo.com/get?key1={{value}}&key2=%27a%20b+c%27');
    });
  });
});
