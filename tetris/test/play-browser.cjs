'use strict';
require('./register.cjs');
for (const group of ['board', 'duels', 'focus', 'landings', 'moments', 'notices', 'plan', 'recovery', 'replay', 'save', 'styles', 'tablet', 'timing']) {
  require('./play/' + group + '.cjs');
}
