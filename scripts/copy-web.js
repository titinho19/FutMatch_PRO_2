const fs = require('fs');
const path = require('path');

const root = __dirname + path.sep + '..';
const out = path.join(root, 'www');
const files = ['index.html', 'styles.css', 'app.js', 'manifest.webmanifest'];

fs.mkdirSync(out, { recursive: true });
for (const file of files) {
  fs.copyFileSync(path.join(root, file), path.join(out, file));
}
fs.cpSync(path.join(root, 'icons'), path.join(out, 'icons'), { recursive: true });
console.log('Web copiada a www/ (' + files.join(', ') + ' + icons/)');
