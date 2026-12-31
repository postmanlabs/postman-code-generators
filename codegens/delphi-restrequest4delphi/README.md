
# codegen-delphi-restrequest4delphi

> Converts Postman-SDK Request into code snippet for Delphi, using RESTRequest4Delphi.

#### Prerequisites
To run Code-Gen, ensure that you have NodeJS >= v8. A copy of the NodeJS installable can be downloaded from https://nodejs.org/en/download/package-manager.

The generated snippets use [RESTRequest4Delphi](https://github.com/viniciussanchez/RESTRequest4Delphi), with its default engine.

## Using the Module
The module will expose an object which will have property `convert` which is the function for converting the Postman-SDK request to Delphi code snippet and `getOptions` function which returns an array of supported options.

### convert function
Convert function takes three parameters

* `request` - Postman-SDK Request Object

* `options` - options is an object which has following properties
    * `includeBoilerplate` - Whether to generate a complete console program
    * `indentType` - String denoting type of indentation for code snippet. eg: 'Space', 'Tab'
    * `indentCount` - The number of indentation characters to add per code level
    * `requestTimeout` - Integer denoting time after which the request will bail out in milli-seconds
    * `trimRequestBody` - Whether or not request body fields should be trimmed

* `callback` - callback function with first parameter as error and second parameter as string for code snippet

##### Example:
```js
var request = new sdk.Request('www.google.com'),  //using postman sdk to create request
    options = {
        indentCount: 2,
        indentType: 'Space',
        requestTimeout: 200,
        trimRequestBody: true
    };
convert(request, options, function(error, snippet) {
    if (error) {
        //  handle error
    }
    //  handle snippet
});
```

### Guidelines for using generated snippet

* Since Postman-SDK Request object doesn't provide complete path of the file, it needs to be manually inserted in case of uploading a file.
* Strings with more than 200 characters are split, because Delphi versions before 12 limit literals to 255 characters.
* Headers with the same name are joined in a single header, because the REST components keep only the last one.
* HEAD, OPTIONS and TRACE need the Indy engine (`RR4D_INDY` directive), and the snippet has a comment about it. For other methods, the snippet is a comment which explains the limitation.
* The library has no option for redirects, so there is no `followRedirect` option.
* The components keep only one parameter with each name, and send a form with a single text field as urlencoded. In these cases, and when a field has its own content type, the snippet uses `TMultipartFormData` or an encoded string as the body.
* This module doesn't support cookies.
