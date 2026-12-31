const _ = require('./lodash'),
  {
    encodeParams,
    flattenFormData,
    getContentTypeConstant,
    getHeaders,
    getMultipartLines,
    getRawBody,
    getUrlStringfromUrlObject,
    hasRepeatedNames,
    sanitizeOptions,
    toDelphiString
  } = require('./util'),

  // Values of REST.Types.TRESTRequestMethod
  SUPPORTED_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

/**
 * Used to get the options specific to this codegen
 *
 * @returns {Array} - Returns an array of option objects
 */
function getOptions () {
  return [
    {
      name: 'Include boilerplate',
      id: 'includeBoilerplate',
      type: 'boolean',
      default: false,
      description: 'Include class definition and import statements in snippet'
    },
    {
      name: 'Set indentation count',
      id: 'indentCount',
      type: 'positiveInteger',
      default: 2,
      description: 'Set the number of indentation characters to add per code level'
    },
    {
      name: 'Set indentation type',
      id: 'indentType',
      type: 'enum',
      availableOptions: ['Tab', 'Space'],
      default: 'Space',
      description: 'Select the character used to indent lines of code'
    },
    {
      name: 'Set request timeout',
      id: 'requestTimeout',
      type: 'positiveInteger',
      default: 0,
      description: 'Set number of milliseconds the request should wait for a response' +
        ' before timing out (use 0 for infinity)'
    },
    {
      name: 'Follow redirects',
      id: 'followRedirect',
      type: 'boolean',
      default: true,
      description: 'Automatically follow HTTP redirects'
    },
    {
      name: 'Trim request body fields',
      id: 'trimRequestBody',
      type: 'boolean',
      default: false,
      description: 'Remove white space and additional lines that may affect the server\'s response'
    }
  ];
}

/**
 * Wraps the statements in a block, or in a complete console program.
 *
 * @param {Object} snippet
 * @param {Array} snippet.units - units used by the snippet
 * @param {Array} snippet.variables - variable declarations
 * @param {Array} snippet.lines - statements, indented as the content of a block
 * @param {String} indent - indentation string
 * @param {Boolean} includeBoilerplate - whether to generate a complete program
 * @returns {String}
 */
function wrapSnippet (snippet, indent, includeBoilerplate) {
  const variables = snippet.variables.map((variable) => { return indent + variable; });

  if (!includeBoilerplate) {
    return [`// uses ${snippet.units.join(', ')};`, 'var', ...variables, 'begin', ...snippet.lines, 'end;'].join('\n');
  }

  return [
    'program PostmanRequest;',
    '',
    '{$APPTYPE CONSOLE}',
    '',
    'uses',
    `${indent}${['System.SysUtils', ...snippet.units].join(', ')};`,
    '',
    'var',
    ...variables,
    'begin',
    `${indent}try`,
    // Continuation lines of a string are safe to indent, because line breaks are always character constants
    ...snippet.lines.join('\n').split('\n').map((line) => { return indent + line; }),
    `${indent}except`,
    `${indent.repeat(2)}on E: Exception do`,
    `${indent.repeat(3)}Writeln(E.ClassName, ': ', E.Message);`,
    `${indent}end;`,
    'end.'
  ].join('\n');
}

/**
 * Generates the statement which adds a header. The value is not encoded, because it would change tokens, for example.
 *
 * @param {String} key - name of the header
 * @param {String} value - Delphi expression with the value of the header
 * @param {String} indent - indentation of the statement
 * @returns {String}
 */
function getHeaderLine (key, value, indent) {
  return `${indent}LRequest.AddParameter(${toDelphiString(key)}, ${value}, pkHTTPHEADER, [poDoNotEncode]);`;
}

/**
 * Generates the statement which adds a string as the body
 *
 * @param {String} content - content of the body
 * @param {String} contentType - TRESTContentType constant
 * @param {Object} context - see parseBody
 * @returns {Array} - lines of code
 */
function getRawBodyLines (content, contentType, context) {
  const prefix = context.indent.repeat(2),
    continuation = context.indent.repeat(3),
    value = toDelphiString(content, context.trim, continuation);

  if (!content) {
    return [];
  }
  if (value.includes('\n')) {
    return [`${prefix}LRequest.AddBody(`, `${continuation}${value},`, `${continuation}${contentType});`];
  }
  return [`${prefix}LRequest.AddBody(${value}, ${contentType});`];
}

/**
 * Generates the statements which add the body to the request
 *
 * @param {Object} request - postman SDK request
 * @param {Object} context
 * @param {Array} context.headers - headers added to the request
 * @param {String} context.contentType - value of the Content-Type header, if any
 * @param {String} context.method - HTTP method
 * @param {Boolean} context.trim - whether to trim the body fields
 * @param {String} context.indent - indentation string
 * @returns {Array} - lines of code
 */
function parseBody (request, context) {
  const body = request.body ? request.body.toJSON() : {},
    { headers, method, trim, indent } = context,
    prefix = indent.repeat(2),
    continuation = indent.repeat(3);
  let params,
    path;

  switch (body.mode) {
    case 'urlencoded':
      params = _.reject(body.urlencoded || [], 'disabled');
      if (hasRepeatedNames(params, headers) || !['POST', 'PUT', 'PATCH'].includes(method)) {
        // The header takes precedence over the content type of the body
        return [getHeaderLine('Content-Type', '\'application/x-www-form-urlencoded\'', prefix),
          ...getRawBodyLines(encodeParams(params, trim), 'ctTEXT_PLAIN', context)];
      }
      return params.map((param) => {
        return `${prefix}LRequest.AddParameter(${toDelphiString(param.key, trim, continuation)}, ` +
          `${toDelphiString(param.value, trim, continuation)}, pkGETorPOST);`;
      });
    case 'formdata':
      params = _.reject(flattenFormData(request.body.formdata), 'disabled');
      if (!params.length) {
        return [];
      }
      if (hasRepeatedNames(params, headers) || params.some((param) => { return param.contentType; }) ||
        (params.length === 1 && params[0].type !== 'file')) {
        // The component would send only one of the repeated fields, and it sends a single field as urlencoded
        context.needsForm = true;
        return [
          ...getMultipartLines(params, trim, prefix, continuation),
          getHeaderLine('Content-Type', 'LForm.MimeTypeHeader', prefix),
          `${prefix}LRequest.AddBody(LForm.Stream, ctAPPLICATION_OCTET_STREAM);`
        ];
      }
      return params.map((param) => {
        const key = toDelphiString(param.key, trim, continuation);

        return param.type === 'file' ?
          `${prefix}LRequest.AddFile(${key}, ${toDelphiString(param.src, false, continuation)});` :
          `${prefix}LRequest.AddParameter(${key}, ${toDelphiString(param.value, trim, continuation)}, pkREQUESTBODY);`;
      });
    case 'file':
      context.needsClasses = true;
      path = toDelphiString(_.get(body, 'file.src') || '/path/to/file', false, continuation);
      return [
        `${prefix}LRequest.AddBody(TFileStream.Create(${path}, fmOpenRead or fmShareDenyWrite),`,
        `${continuation}ctAPPLICATION_OCTET_STREAM, ooREST);`
      ];
    default:
      return getRawBodyLines(getRawBody(body), getContentTypeConstant(context.contentType) ||
        (body.mode === 'graphql' && !context.contentType ? 'ctAPPLICATION_JSON' : 'ctTEXT_PLAIN'), context);
  }
}

/**
 * Converts Postman sdk request object to a Delphi code snippet which uses TRESTClient
 *
 * @param {Object} request - postman-SDK request object
 * @param {Object} options
 * @param {Boolean} options.includeBoilerplate - whether to generate a complete program
 * @param {String} options.indentType - type for indentation eg: Space, Tab
 * @param {Number} options.indentCount - number of spaces or tabs for indentation.
 * @param {Number} options.requestTimeout - time in milli-seconds after which request will bail out
 * @param {Boolean} options.followRedirect - whether to follow redirects
 * @param {Boolean} options.trimRequestBody - whether to trim fields in request body or not
 * @param {Function} callback - callback function with parameters (error, snippet)
 */
function convert (request, options, callback) {
  if (_.isFunction(options)) {
    callback = options;
    options = {};
  }
  else if (!_.isFunction(callback)) {
    throw new Error('Delphi-RESTClient-Converter: callback is not valid function');
  }
  options = sanitizeOptions(options, getOptions());

  const method = String(request.method || 'GET').toUpperCase(),
    indent = (options.indentType === 'Tab' ? '\t' : ' ').repeat(options.indentCount),
    prefix = indent.repeat(2),
    mode = _.get(request, 'body.mode'),
    lines = [],
    units = ['REST.Client', 'REST.Types'];
  let bodyLines,
    contentType,
    contentTypeHeader,
    context,
    headers;

  if (!SUPPORTED_METHODS.includes(method)) {
    return callback(null, [
      `// TRESTRequest supports only the methods ${SUPPORTED_METHODS.join(', ')}.`,
      '// This request uses another method, so it cannot be sent with TRESTClient.'
    ].join('\n'));
  }

  headers = getHeaders(request);
  contentTypeHeader = headers.find((header) => { return header.key.toLowerCase() === 'content-type'; });
  contentType = contentTypeHeader && contentTypeHeader.value;
  if (mode === 'formdata' || mode === 'urlencoded' ||
    (mode === 'raw' || mode === 'graphql') && getContentTypeConstant(contentType)) {
    // This header is generated from the body
    headers = headers.filter((header) => { return header !== contentTypeHeader; });
  }
  context = {
    headers: headers,
    contentType: contentType,
    method: method,
    trim: options.trimRequestBody,
    indent: indent
  };
  bodyLines = parseBody(request, context);

  lines.push(
    `${indent}LClient := TRESTClient.Create(nil);`,
    `${indent}LRequest := TRESTRequest.Create(nil);`,
    `${indent}LResponse := TRESTResponse.Create(nil);`,
    ...context.needsForm ? [`${indent}LForm := TMultipartFormData.Create;`] : [],
    `${indent}try`,
    `${prefix}LClient.BaseURL := ${toDelphiString(getUrlStringfromUrlObject(request.url), false, prefix + indent)};`
  );
  if (!options.followRedirect) {
    lines.push(`${prefix}LClient.HandleRedirects := False;`);
  }
  lines.push(
    `${prefix}LRequest.Client := LClient;`,
    `${prefix}LRequest.Response := LResponse;`,
    `${prefix}LRequest.Method := rm${method};`
  );
  if (options.requestTimeout > 0) {
    lines.push(`${prefix}LRequest.Timeout := ${options.requestTimeout};`);
  }
  headers.forEach((header) => {
    lines.push(getHeaderLine(header.key, toDelphiString(header.value, false, prefix + indent), prefix));
  });
  lines.push(
    ...bodyLines,
    `${prefix}LRequest.Execute;`,
    `${prefix}Writeln(LResponse.Content);`,
    `${indent}finally`,
    ...context.needsForm ? [`${prefix}LForm.Free;`] : [],
    `${prefix}LResponse.Free;`,
    `${prefix}LRequest.Free;`,
    `${prefix}LClient.Free;`,
    `${indent}end;`
  );

  context.needsForm && units.unshift('System.Net.Mime');
  if (context.needsClasses) {
    units.unshift('System.Classes');
    !options.includeBoilerplate && units.unshift('System.SysUtils');
  }

  return callback(null, wrapSnippet({
    units: units,
    variables: [
      'LClient: TRESTClient;',
      'LRequest: TRESTRequest;',
      'LResponse: TRESTResponse;',
      ...context.needsForm ? ['LForm: TMultipartFormData;'] : []
    ],
    lines: lines
  }, indent, options.includeBoilerplate));
}

module.exports = {
  convert: convert,
  getOptions: getOptions
};
