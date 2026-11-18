const fs = require('node:fs');
const path = require('node:path');
const cache = new Map();
function moduleURL(name) {
  if (cache.has(name)) return cache.get(name);
  const source = fs.readFileSync(path.join(__dirname, '../../src/lib', `${name}.js`), 'utf8').replace(/from (["'])\.\/([^"']+)\1/g, (_, quote, dependency) => `from ${JSON.stringify(moduleURL(dependency))}`);
  const url = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
  cache.set(name, url);
  return url;
}
module.exports = (name) => import(moduleURL(name));
