const _ = require('./lodash'),
  {
    encodeParams,
    flattenFormData,
    getHeaders,
    getMultipartLines,
    getRawBody,
    getUrlStringfromUrlObject,
    hasRepeatedNames,
    sanitizeOptions,
    toDelphiString
  } = require('./util'),

  // Methods supported by all the engines of the library
  METHODS = { GET: 'Get', POST: 'Post', PUT: 'Put', PATCH: 'Patch', DELETE: 'Delete' },

  // Methods supported only when the project is compiled with the RR4D_INDY directive
  INDY_METHODS = { HEAD: 'Head', OPTIONS: 'Options', TRACE: 'Trace' };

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
 * Generates the call which adds a string as the body
 *
 * @param {String} content - content of the body
 * @param {Object} context - see parseBody
 * @returns {Array} - lines of code
 */
function getRawBodyLines (content, context) {
  const prefix = context.indent.repeat(2),
    continuation = context.indent.repeat(3),
    value = toDelphiString(content, context.trim, continuation);

  if (!content) {
    return [];
  }
  if (value.includes('\n')) {
    return [`${prefix}.AddBody(`, `${continuation}${value})`];
  }
  return [`${prefix}.AddBody(${value})`];
}

/**
 * Generates the calls which add the body to the request
 *
 * @param {Object} request - postman SDK request
 * @param {Object} context - parseBody sets contentType, formLines and needsClasses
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
    continuation = indent.repeat(3),
    defaultContentType = { file: 'application/octet-stream', graphql: 'application/json', raw: 'text/plain' };
  let content,
    params;

  switch (body.mode) {
    case 'urlencoded':
      params = _.reject(body.urlencoded || [], 'disabled');
      if (hasRepeatedNames(params, headers) || !['POST', 'PUT', 'PATCH'].includes(method)) {
        context.contentType = '\'application/x-www-form-urlencoded\'';
        return getRawBodyLines(encodeParams(params, trim), context);
      }
      // The library generates the header
      context.contentType = null;
      return params.map((param) => {
        return `${prefix}.AddFieldXWwwForm(${toDelphiString(param.key, trim, continuation)}, ` +
          `${toDelphiString(param.value, trim, continuation)})`;
      });
    case 'formdata':
      params = _.reject(flattenFormData(request.body.formdata), 'disabled');
      context.contentType = null;
      if (!params.length) {
        return [];
      }
      if (hasRepeatedNames(params, headers) || params.some((param) => { return param.contentType; }) ||
        (params.length === 1 && params[0].type !== 'file')) {
        // The library would send only one of the repeated fields, and it sends a single field as urlencoded
        context.contentType = 'LForm.MimeTypeHeader';
        context.formLines = getMultipartLines(params, trim, prefix, continuation);
        return [`${prefix}.AddBody(LForm.Stream, False)`];
      }
      return params.map((param) => {
        const key = toDelphiString(param.key, trim, continuation);

        return param.type === 'file' ?
          `${prefix}.AddFile(${key}, ${toDelphiString(param.src, false, continuation)})` :
          `${prefix}.AddFieldFormData(${key}, ${toDelphiString(param.value, trim, continuation)})`;
      });
    case 'file':
      context.needsClasses = true;
      context.contentType = context.contentType || toDelphiString(defaultContentType.file);
      content = toDelphiString(_.get(body, 'file.src') || '/path/to/file', false, continuation);
      return [`${prefix}.AddBody(TFileStream.Create(${content}, fmOpenRead or fmShareDenyWrite))`];
    default:
      content = getRawBodyLines(getRawBody(body), context);
      if (content.length && !context.contentType) {
        // The default of the library is JSON
        context.contentType = toDelphiString(defaultContentType[body.mode] || defaultContentType.raw);
      }
      return content;
  }
}

/**
 * Converts Postman sdk request object to a Delphi code snippet which uses RESTRequest4Delphi
 *
 * @param {Object} request - postman-SDK request object
 * @param {Object} options
 * @param {Boolean} options.includeBoilerplate - whether to generate a complete program
 * @param {String} options.indentType - type for indentation eg: Space, Tab
 * @param {Number} options.indentCount - number of spaces or tabs for indentation.
 * @param {Number} options.requestTimeout - time in milli-seconds after which request will bail out
 * @param {Boolean} options.trimRequestBody - whether to trim fields in request body or not
 * @param {Function} callback - callback function with parameters (error, snippet)
 */
function convert (request, options, callback) {
  if (_.isFunction(options)) {
    callback = options;
    options = {};
  }
  else if (!_.isFunction(callback)) {
    throw new Error('Delphi-RESTRequest4Delphi-Converter: callback is not valid function');
  }
  options = sanitizeOptions(options, getOptions());

  const method = String(request.method || 'GET').toUpperCase(),
    useIndy = INDY_METHODS.hasOwnProperty(method),
    indent = (options.indentType === 'Tab' ? '\t' : ' ').repeat(options.indentCount),
    prefix = indent.repeat(2),
    lines = [],
    units = ['RESTRequest4D'];
  let bodyLines,
    contentTypeHeader,
    context,
    headers,
    snippet;

  if (!useIndy && !METHODS.hasOwnProperty(method)) {
    return callback(null, [
      '// RESTRequest4Delphi supports only the methods ' +
        `${Object.keys(METHODS).concat(Object.keys(INDY_METHODS)).join(', ')}.`,
      '// This request uses another method, so it cannot be sent with this library.'
    ].join('\n'));
  }

  headers = getHeaders(request);
  contentTypeHeader = headers.find((header) => { return header.key.toLowerCase() === 'content-type'; });
  headers = headers.filter((header) => { return header !== contentTypeHeader; });
  context = {
    headers: headers,
    contentType: contentTypeHeader && toDelphiString(contentTypeHeader.value),
    method: method,
    trim: options.trimRequestBody,
    indent: indent
  };
  bodyLines = parseBody(request, context);

  lines.push(`${indent}LResponse := TRequest.New`,
    `${prefix}.BaseURL(${toDelphiString(getUrlStringfromUrlObject(request.url), false, prefix + indent)})`);
  if (options.requestTimeout > 0) {
    lines.push(`${prefix}.Timeout(${options.requestTimeout})`);
  }
  if (context.contentType) {
    lines.push(`${prefix}.ContentType(${context.contentType})`);
  }
  headers.forEach((header) => {
    lines.push(`${prefix}.AddHeader(${toDelphiString(header.key)}, ` +
      `${toDelphiString(header.value, false, prefix + indent)}${useIndy ? '' : ', [poDoNotEncode]'})`);
  });
  lines.push(
    ...bodyLines,
    `${prefix}.${METHODS[method] || INDY_METHODS[method]};`,
    `${indent}Writeln(LResponse.Content);`
  );

  if (context.formLines) {
    units.unshift('System.Net.Mime');
    // Continuation lines of a string are safe to indent, because line breaks are always character constants
    lines.splice(0, lines.length,
      `${indent}LForm := TMultipartFormData.Create;`,
      `${indent}try`,
      ...context.formLines,
      ...lines.join('\n').split('\n').map((line) => { return indent + line; }),
      `${indent}finally`,
      `${prefix}LForm.Free;`,
      `${indent}end;`);
  }
  if (context.needsClasses) {
    units.unshift('System.Classes');
    !options.includeBoilerplate && units.unshift('System.SysUtils');
  }

  snippet = wrapSnippet({
    units: units,
    variables: [
      ...context.formLines ? ['LForm: TMultipartFormData;'] : [],
      'LResponse: IResponse;'
    ],
    lines: lines
  }, indent, options.includeBoilerplate);

  if (useIndy) {
    snippet = `// The ${method} method requires the Indy engine: ` +
      `add RR4D_INDY to the conditional defines of the project\n${snippet}`;
  }

  return callback(null, snippet);
}

module.exports = {
  convert: convert,
  getOptions: getOptions
};
