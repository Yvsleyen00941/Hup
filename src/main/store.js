'use strict';
// Settings in a small JSON file in the app's user data folder.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const { DEFAULT_ON } = require('./sites');

const DEFAULTS = {
  enabled: true,
  graceSec: 10,      // how long you may look before he shows up
  countdownSec: 10,  // how long he waits before he closes the tab
  sites: DEFAULT_ON,
  sound: true,
  breakUntil: 0,
  closedCount: 0,
};

let data = null;
const file = () => path.join(app.getPath('userData'), 'settings.json');

function load() {
  if (data) return data;
  try { data = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file(), 'utf8')) }; } catch { data = { ...DEFAULTS }; }
  return data;
}
function save() {
  try { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), JSON.stringify(data, null, 2)); } catch { /* ignore */ }
}
module.exports = {
  get: (k) => load()[k],
  set: (k, v) => { load()[k] = v; save(); },
  all: () => load(),
};
