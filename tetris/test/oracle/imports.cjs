const root = require('node:path').resolve(__dirname, '../..');
require(root + '/test/register.cjs');
const wasm = require(root + '/test/wasm.cjs');
module.exports = {
  wasm,
  ...require(root + '/src/modules/logic/Round.ts'),
  ...require(root + '/src/modules/logic/Pressure.ts'),
  ...require(root + '/src/modules/wasm/Planner.ts'),
  ...require(root + '/src/modules/wasm/Proof.ts'),
  ...require(root + '/src/modules/wasm/Route.ts'),
  ...require(root + '/src/constants.ts'),
  ...require(root + '/bench/play.cjs'),
};
