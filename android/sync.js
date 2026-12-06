const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'www'), dst = path.join(__dirname, 'www');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
console.log('synced www ->', dst);
