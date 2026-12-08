'use strict';
// Test preloader: fail any network attempt, including an attempt caught by tested code.
let attempts = 0;
function denied() { attempts++; throw Error('parallel_nutrition_network_prohibited'); }
require('node:net').Socket.prototype.connect = denied;
require('node:net').Server.prototype.listen = denied;
require('node:tls').connect = denied;
for (const name of ['node:http','node:https']) {
  const api = require(name); api.request = denied; api.get = denied;
}
require('node:dgram').createSocket = denied;
for (const api of [require('node:dns'),require('node:dns').promises]) {
  for (const key of Object.keys(api)) if (/^(lookup|resolve|reverse)/.test(key)) api[key] = denied;
}
globalThis.fetch = denied;
globalThis.WebSocket = class { constructor() { denied(); } };
process.on('exit', () => { if (attempts) {process.stderr.write('Network attempts: '+attempts+'\n'); process.exitCode = 1;} });
