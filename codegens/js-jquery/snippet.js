var { JSDOM } = require('jsdom');
var XMLHttpRequest = require('xmlhttprequest').XMLHttpRequest;
var $ = require('jquery')(new JSDOM('').window);
$.ajaxSettings.xhr = function () { return new XMLHttpRequest(); };
console.log = function (response) {
  process.stdout.write(typeof response === 'string' ? response : JSON.stringify(response));
};
var settings = {
  "url": "https://postman-echo.com/get",
  "method": "GET",
  "timeout": 0,
  "headers": {
    "key": ["value1", "value2"]
  },
};

$.ajax(settings).done(function (response) {
  console.log(response);
});