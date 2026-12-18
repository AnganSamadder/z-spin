const fs = require('node:fs');
const path = require('node:path');
const wasm = require('../wasm/z_spin_engine.js');
wasm.initSync({ module: fs.readFileSync(path.join(__dirname,'../wasm/z_spin_engine_bg.wasm')) });
module.exports = wasm;
