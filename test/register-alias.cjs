const { resolve } = require('node:path');
const { register } = require('tsconfig-paths');

// Las pruebas de Node cargan el JavaScript que genera nest build.
register({
  baseUrl: resolve(__dirname, '../dist'),
  paths: { '@/*': ['*'] },
});
