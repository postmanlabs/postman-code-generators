const _ = require('./lodash');

const self = module.exports = {
  /**
   * Converts a string into a Delphi string expression, already quoted.
   *
   * Quotes are doubled and control characters become character constants (#10, #13, ...), so the generated value does
   * not depend on the line endings of the source file. Delphi versions before 12 do not accept literals with more than
   * 255 characters, so long values are split and concatenated.
   *
   * @param {String} inputString - value to be converted
   * @param {Boolean} [trim] - indicates whether to trim string or not
   * @param {String} [indent] - indentation of the continuation lines
   * @returns {String}
   */
  toDelphiString: function (inputString, trim, indent) {
    if (typeof inputString !== 'string') {
      return '\'\'';
    }

    const value = trim ? inputString.trim() : inputString,
      // A chunk ends in a line break or when it reaches the maximum size. Surrogate pairs are never split.
      chunks = value.match(/(?:[^\r\n]{1,200}(?:\r\n|\r|\n)?|\r\n|\r|\n)/gu) || [];

    if (!chunks.length) {
      return '\'\'';
    }

    return chunks.map((chunk) => {
      return chunk
        // eslint-disable-next-line no-control-regex
        .split(/([\u0000-\u001f\u007f]+)/)
        .map((part, index) => {
          if (index % 2) {
            return Array.from(part).map((char) => { return '#' + char.charCodeAt(0); }).join('');
          }
          return part && '\'' + part.replace(/'/g, '\'\'') + '\'';
        })
        .join('');
    }).join(' +\n' + (indent || ''));
  },

  /**
   *
   * @param {Object} urlObject The request sdk request.url object
   * @returns {String} The final string after parsing all the parameters of the url including
   * protocol, auth, host, port, path, query, hash
   * This will be used because the url.toString() method returned the URL with non encoded query string
   * and hence a manual call is made to getQueryString() method with encode option set as true.
   */
  getUrlStringfromUrlObject: function (urlObject) {
    var url = '';
    if (!urlObject) {
      return url;
    }
    if (urlObject.protocol) {
      url += (urlObject.protocol.endsWith('://') ? urlObject.protocol : urlObject.protocol + '://');
    }
    if (urlObject.auth && urlObject.auth.user) {
      url = url + ((urlObject.auth.password) ?
        urlObject.auth.user + ':' + urlObject.auth.password : urlObject.auth.user) + '@';
    }
    if (urlObject.host) {
      url += urlObject.getHost();
    }
    if (urlObject.port) {
      url += ':' + urlObject.port.toString();
    }
    if (urlObject.path) {
      url += urlObject.getPath();
    }
    if (urlObject.query && urlObject.query.count()) {
      let queryString = self.getQueryString(urlObject);
      queryString && (url += '?' + queryString);
    }
    if (urlObject.hash) {
      url += '#' + urlObject.hash;
    }

    return url;
  },

  /**
     * @param {Object} urlObject
     * @returns {String}
     */
  getQueryString: function (urlObject) {
    let isFirstParam = true,
      params = _.get(urlObject, 'query.members'),
      result = '';
    if (Array.isArray(params)) {
      result = _.reduce(params, function (result, param) {
        if (param.disabled === true) {
          return result;
        }

        if (isFirstParam) {
          isFirstParam = false;
        }
        else {
          result += '&';
        }

        return result + self.encodeParam(param.key) + '=' + self.encodeParam(param.value);
      }, result);
    }

    return result;
  },

  /**
   * Encode param except the following characters- [,{,},],%,+
   *
   * @param {String} param
   * @returns {String}
   */
  encodeParam: function (param) {
    return encodeURIComponent(param)
      .replace(/%5B/g, '[')
      .replace(/%7B/g, '{')
      .replace(/%5D/g, ']')
      .replace(/%7D/g, '}')
      .replace(/%2B/g, '+')
      .replace(/%25/g, '%')
      .replace(/'/g, '%27');
  },

  /**
    * sanitizes input options
    *
    * @param {Object} options - Options provided by the user
    * @param {Array} optionsArray - options array received from getOptions function
    *
    * @returns {Object} - Sanitized options object
    */
  sanitizeOptions: function (options, optionsArray) {
    var result = {},
      defaultOptions = {},
      id;
    optionsArray.forEach((option) => {
      defaultOptions[option.id] = {
        default: option.default,
        type: option.type
      };
      if (option.type === 'enum') {
        defaultOptions[option.id].availableOptions = option.availableOptions;
      }
    });

    for (id in options) {
      if (options.hasOwnProperty(id)) {
        if (defaultOptions[id] === undefined) {
          continue;
        }
        switch (defaultOptions[id].type) {
          case 'boolean':
            if (typeof options[id] !== 'boolean') {
              result[id] = defaultOptions[id].default;
            }
            else {
              result[id] = options[id];
            }
            break;
          case 'positiveInteger':
            if (typeof options[id] !== 'number' || options[id] < 0) {
              result[id] = defaultOptions[id].default;
            }
            else {
              result[id] = options[id];
            }
            break;
          case 'enum':
            if (!defaultOptions[id].availableOptions.includes(options[id])) {
              result[id] = defaultOptions[id].default;
            }
            else {
              result[id] = options[id];
            }
            break;
          default:
            result[id] = options[id];
        }
      }
    }

    for (id in defaultOptions) {
      if (defaultOptions.hasOwnProperty(id)) {
        if (result[id] === undefined) {
          result[id] = defaultOptions[id].default;
        }
      }
    }
    return result;
  },

  /**
   * Splits form data params with multiple files into one param per file.
   *
   * @param {Object} formdata - form data property list of the request body
   * @returns {Array} - Form data params, each one with a single file path
   */
  flattenFormData: function (formdata) {
    const formdataArray = [];

    formdata.members.forEach((param) => {
      const { key, type, disabled, contentType } = param;

      if (type !== 'file') {
        self.addFormParam(formdataArray, key, type, param.value, disabled, contentType);
      }
      else if (Array.isArray(param.src) && param.src.length) {
        param.src.forEach((filePath) => {
          self.addFormParam(formdataArray, key, type, filePath, disabled, contentType);
        });
      }
      else {
        const src = typeof param.src === 'string' && param.src ? param.src : '/path/to/file';
        self.addFormParam(formdataArray, key, type, src, disabled, contentType);
      }
    });

    return formdataArray;
  },

  /**
   * Returns the enabled headers. Headers with the same name are joined in a single one, because the REST components
   * keep only the last header with a given name.
   *
   * @param {Object} request - postman SDK request
   * @returns {Array} - Array of { key, value }
   */
  getHeaders: function (request) {
    const headers = [],
      byName = new Map();

    _.forEach(request.toJSON().header || [], (header) => {
      const key = String(header.key || '').trim(),
        name = key.toLowerCase(),
        value = typeof header.value === 'string' ? header.value : '';

      if (!key || header.disabled) {
        return;
      }
      if (byName.has(name)) {
        byName.get(name).value += (name === 'cookie' ? '; ' : ', ') + value;
        return;
      }
      byName.set(name, { key, value });
      headers.push(byName.get(name));
    });

    return headers;
  },

  /**
   * Returns the REST.Types constant for a content type.
   *
   * @param {String} contentType - content type, without parameters
   * @returns {String|undefined} - undefined when there is no known constant
   */
  getContentTypeConstant: function (contentType) {
    return {
      'application/javascript': 'ctAPPLICATION_JAVASCRIPT',
      'application/json': 'ctAPPLICATION_JSON',
      'application/octet-stream': 'ctAPPLICATION_OCTET_STREAM',
      'application/xml': 'ctAPPLICATION_XML',
      'text/html': 'ctTEXT_HTML',
      'text/plain': 'ctTEXT_PLAIN',
      'text/xml': 'ctTEXT_XML'
    }[String(contentType || '').trim().toLowerCase()];
  },

  /**
   * Checks whether the params cannot be added one by one. The components keep only one param with each name, including
   * the headers.
   *
   * @param {Array} params - enabled body params
   * @param {Array} headers - headers added to the request
   * @returns {Boolean}
   */
  hasRepeatedNames: function (params, headers) {
    const names = params.concat(headers).map((param) => { return String(param.key).trim().toLowerCase(); });

    return new Set(names).size !== names.length;
  },

  /**
   * Generates the statements which add the params to a TMultipartFormData variable called LForm.
   *
   * @param {Array} params - enabled form data params
   * @param {Boolean} trim - whether to trim the params
   * @param {String} indent - indentation of the statements
   * @param {String} continuation - indentation of the continuation lines
   * @returns {Array} - lines of code
   */
  getMultipartLines: function (params, trim, indent, continuation) {
    return params.map((param) => {
      const isFile = param.type === 'file',
        args = [
          self.toDelphiString(param.key, trim, continuation),
          self.toDelphiString(isFile ? param.src : param.value, !isFile && trim, continuation)
        ];

      param.contentType && args.push(self.toDelphiString(param.contentType));
      return `${indent}LForm.${isFile ? 'AddFile' : 'AddField'}(${args.join(', ')});`;
    });
  },

  /**
   * Encodes the params as application/x-www-form-urlencoded
   *
   * @param {Array} params - enabled urlencoded params
   * @param {Boolean} trim - whether to trim the params
   * @returns {String}
   */
  encodeParams: function (params, trim) {
    const encode = (value) => {
      const text = typeof value === 'string' ? value : '';

      return encodeURIComponent(trim ? text.trim() : text);
    };

    return params.map((param) => { return `${encode(param.key)}=${encode(param.value)}`; }).join('&');
  },

  /**
   * Returns the request body as a string, for the raw and graphql modes.
   *
   * @param {Object} body - request body as JSON
   * @returns {String}
   */
  getRawBody: function (body) {
    if (body.mode === 'graphql') {
      const graphql = body.graphql || {};
      let variables;

      try {
        variables = JSON.parse(graphql.variables);
      }
      catch (e) {
        variables = {};
      }
      return JSON.stringify({ query: graphql.query || '', variables: variables });
    }
    return typeof body.raw === 'string' ? body.raw : '';
  },

  /**
 *
 * @param {Array} array - form data array
 * @param {String} key - key of form data param
 * @param {String} type - type of form data param(file/text)
 * @param {String} val - value/src property of form data param
 * @param {String} disabled - Boolean denoting whether the param is disabled or not
 * @param {String} contentType - content type header of the param
 *
 * Appends a single param to form data array
 */
  addFormParam: function (array, key, type, val, disabled, contentType) {
    if (type === 'file') {
      array.push({
        key: key,
        type: type,
        src: val,
        disabled: disabled,
        contentType: contentType
      });
    }
    else {
      array.push({
        key: key,
        type: type,
        value: val,
        disabled: disabled,
        contentType: contentType
      });
    }
  }
};
