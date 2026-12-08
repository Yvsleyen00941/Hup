'use strict';
// Overlay preload: the cursor (read every frame) and a small IPC bridge to main.
const { contextBridge, ipcRenderer } = require('electron');
const native = require('../native/index.js');

let origin = { x: 0, y: 0, s: 1 }; // the display this overlay covers, so global -> local

const CHANNELS = new Set(['start', 'update', 'left', 'stomp-result', 'origin']);

contextBridge.exposeInMainWorld('hup', {
  platform: process.platform,
  cursor: () => {
    let c = null;
    try { c = native.cursor(); } catch { return null; }
    if (!c) return null;
    return { x: (c.x - origin.x) / origin.s, y: (c.y - origin.y) / origin.s };
  },
  on: (channel, cb) => {
    if (!CHANNELS.has(channel)) return;
    ipcRenderer.on('hup:' + channel, (_e, data) => {
      if (channel === 'origin') { origin = data; return; }
      cb(data);
    });
  },
  ready: () => ipcRenderer.send('hup:ready'),
  stomp: () => ipcRenderer.send('hup:stomp'),
  done: () => ipcRenderer.send('hup:done'),
  snap: (name, url) => ipcRenderer.send('hup:snap', name, url),
});
