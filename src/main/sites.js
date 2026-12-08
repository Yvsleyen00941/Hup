'use strict';
// Which tabs count as doomscrolling. Matched on the URL where we have it (Mac), on the title otherwise (Windows).
// Title patterns are strict on purpose (Windows only sees titles): "Threads in Java" or "How Instagram scaled"
// are study material, not feeds. They look for how the sites themselves end their titles.
const SITES = [
  { id: 'tiktok', name: 'TikTok', hosts: ['tiktok.com'], title: /(^TikTok$|\| TikTok$|^TikTok - Make Your Day)/ },
  { id: 'instagram', name: 'Instagram', hosts: ['instagram.com'], title: /(^Instagram$|•\s*Instagram( photos and videos)?$)/ },
  { id: 'shorts', name: 'YouTube Shorts', hosts: ['youtube.com'], path: /^\/shorts\b/, title: null },
  { id: 'x', name: 'X / Twitter', hosts: ['x.com', 'twitter.com'], title: /(\/ X$|^X$| on X: "|\/ Twitter$)/ },
  { id: 'reddit', name: 'Reddit', hosts: ['reddit.com'], title: /(^Reddit - |: r\/\w+$|^r\/\w+$|^Reddit$)/ },
  { id: 'facebook', name: 'Facebook', hosts: ['facebook.com'], title: /(^Facebook$|\| Facebook$)/ },
  { id: 'snapchat', name: 'Snapchat', hosts: ['snapchat.com'], title: /(^Snapchat$|\| Snapchat$)/ },
  { id: 'threads', name: 'Threads', hosts: ['threads.net', 'threads.com'], title: /(^Threads$| on Threads$|• Threads$)/ },
];

const DEFAULT_ON = ['tiktok', 'instagram', 'shorts', 'x', 'reddit', 'facebook', 'snapchat', 'threads'];

function hostMatches(host, h) { return host === h || host.endsWith('.' + h); }

/** info: { url?, title? }. Returns the matched site or null. */
function match(info, enabledIds) {
  const on = new Set(enabledIds || DEFAULT_ON);
  let u = null;
  if (info.url) { try { u = new URL(info.url); } catch { u = null; } }
  for (const s of SITES) {
    if (!on.has(s.id)) continue;
    if (u) {
      if (s.hosts.some((h) => hostMatches(u.hostname.toLowerCase(), h)) && (!s.path || s.path.test(u.pathname))) return s;
    } else if (info.title && s.title && s.title.test(info.title.replace(/^\(\d+\+?\)\s*/, '').trim())) return s;
  }
  return null;
}

module.exports = { SITES, DEFAULT_ON, match };
