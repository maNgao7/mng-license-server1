'use strict';
function installed(name) {
  return require.resolve(name);
}
module.exports = { installed };
