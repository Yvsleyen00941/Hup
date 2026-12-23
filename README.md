# Hup

[![Website](https://img.shields.io/badge/Website-yorben.me%2Fhup-08090d?style=flat-square&logo=safari)](https://yorben.me/hup/)
[![Homebrew](https://img.shields.io/badge/Homebrew-cask-FBB040?style=flat-square&logo=homebrew)](https://github.com/Yvsleyen00941/homebrew-tap)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-macOS%2012%2B%20%C2%B7%20Windows%2010%2F11-lightgrey?style=flat-square)](https://yorben.me/hup/)

A little study buddy who catches you doomscrolling and smashes the tab shut.

**Download v0.1.1:** [Mac (Apple silicon)](https://github.com/Yvsleyen00941/Hup/releases/download/v0.1.1/Hup-macOS-arm64-v0.1.1.dmg) · [Mac (Intel)](https://github.com/Yvsleyen00941/Hup/releases/download/v0.1.1/Hup-macOS-x64-v0.1.1.dmg) · [Windows installer](https://github.com/Yvsleyen00941/Hup/releases/download/v0.1.1/Hup-Windows-x64-Setup-v0.1.1.exe) · [Windows portable](https://github.com/Yvsleyen00941/Hup/releases/download/v0.1.1/Hup-Windows-x64-Portable-v0.1.1.exe) · free, no account

Open TikTok while you should be studying and Hup peeks up over the edge of your browser:
"Hup! Back to studying." Leave the tab and he cheers. Stay, and he counts down, climbs onto
the tab and hits it with his mallet until it cracks and shatters. The real tab closes underneath.

![Hup in action: he peeks over a browser on a TikTok-like feed, counts down, hammers the tab until it shatters, and the study notes come back](docs/hup.gif)

<sub>The desktop and the feed in this animation are made up. The little guy is Hup's own.</sub>

This is version 0.1, the first public version, for Mac and Windows. It was made for exam season.

## Install

- **Mac:** download the `.dmg` for [Apple silicon](https://github.com/Yvsleyen00941/Hup/releases/download/v0.1.1/Hup-macOS-arm64-v0.1.1.dmg)
  or [Intel](https://github.com/Yvsleyen00941/Hup/releases/download/v0.1.1/Hup-macOS-x64-v0.1.1.dmg) and drag Hup
  to Applications. Hup isn't notarized, so the first time go to System Settings → Privacy & Security and click
  Open Anyway. macOS 12 or later.
- **Homebrew:** `brew install --cask Yvsleyen00941/tap/hup`
- **Windows:** the [installer](https://github.com/Yvsleyen00941/Hup/releases/download/v0.1.1/Hup-Windows-x64-Setup-v0.1.1.exe)
  (no admin rights needed) or the [portable .exe](https://github.com/Yvsleyen00941/Hup/releases/download/v0.1.1/Hup-Windows-x64-Portable-v0.1.1.exe).
  Windows 10 or 11, 64-bit. If SmartScreen warns you, click More info → Run anyway.
- **Scoop:** `scoop bucket add yorben https://github.com/Yvsleyen00941/scoop-bucket`, then `scoop install yorben/hup`

Hup lives in the menu bar (Mac) or the notification area (Windows). There's no window and no Dock icon.

## What it does

- **He watches the feeds, not you.** TikTok, Instagram, YouTube Shorts, X, Reddit, Facebook, Snapchat and
  Threads, each one switchable in the menu. Normal YouTube videos, Google Docs, PDFs and everything else are left alone.
  YouTube Shorts works on a Mac only for now: on Windows Hup sees page titles, and a Short's title looks like any other video's.
- **A warning first.** After 10 seconds on a feed he climbs up over the top of your browser window and tells you
  to get back to work. Switch tabs and he cheers you on and climbs back down.
- **Then the mallet.** Stay on the feed and he counts down from 10, jumps onto the tab and hits it three times.
  Cracks run through it, it shatters, and the tab is closed for real.
- **A 10-minute break** when you need one, straight from the menu. He stays away until it's over.
- **Your own timing.** He shows up after 5, 10, 30 or 60 seconds and closes the tab after 5, 10 or 20.
- **He keeps count** of how many tabs he's closed for you.
- Speaks English and Dutch, following your system language.

## Browsers

| | Mac | Windows |
|---|---|---|
| Safari | ✓ | — |
| Chrome, Edge, Brave, Arc, Vivaldi, Opera | ✓ | ✓ |
| Firefox | — | ✓ |

On the Mac, Hup asks the browser for the address of the tab in front of you (an Automation permission,
once per browser: macOS asks the first time). On Windows it reads the window title, which holds the page title,
and closes the tab with Ctrl+W. Titles are matched strictly on purpose: a page called "Threads in Java" or
"How Instagram scaled" is study material, not a feed, and he leaves it alone.

The Windows version is new. If he lands in the wrong spot or misses a tab, please
[open an issue](https://github.com/Yvsleyen00941/Hup/issues).

## Privacy

Hup reads only the address or title of the tab in front of you, once a second, and only to compare it with the
list of feeds. Nothing is saved except your settings and the number of tabs he closed, and Hup never goes online.
It needs no Accessibility or Screen Recording permission.

## Build it yourself

```sh
npm install
npm start              # run from source
npm run dev -- --demo  # show him on the window in front, right away
npm run dist:mac       # Hup-macOS-arm64/x64 .dmg in dist/
npm run dist:win       # installer and portable .exe in dist/
```

Built with Electron. The little guy, the cracks and the shards are drawn with plain canvas paths, so he stays
sharp on any screen. [koffi](https://koffi.dev) reads the front window on Windows and the Mac.

## More from me

- [Frostline](https://github.com/Yvsleyen00941/Frostline): snow piles up on your windows and a little red plow clears it. Mac and Windows.
- [Snow for websites](https://github.com/Yvsleyen00941/frostline-snow): Frostline's snow on any website, in one line of code.
- [Snowfield](https://yorben.me/snowfield/): one real map of the world under snow, that everybody draws on together, live. In your browser.
- [Veil](https://github.com/Yvsleyen00941/Veil): everything but the app you're working in freezes over.
- [Rime](https://github.com/Yvsleyen00941/Rime): a PDF reader that freezes your screen around the page.
- [Tape](https://github.com/Yvsleyen00941/Tape) and [Needle](https://github.com/Yvsleyen00941/Needle): a stock ticker and a now-playing record for the corner of your Mac screen.

Hup's page: [yorben.me/hup](https://yorben.me/hup/).

Study guide, with Screen Time, Focus sessions and blockers compared: [English](https://yorben.me/guides/stop-doomscrolling-while-studying/) · [Nederlands](https://yorben.me/guides/stoppen-met-scrollen-tijdens-het-studeren/) · [Deutsch](https://yorben.me/guides/doomscrolling-beim-lernen-stoppen/) · [Français](https://yorben.me/guides/arreter-de-scroller-en-revisant/) · [Español](https://yorben.me/guides/dejar-de-hacer-scroll-mientras-estudias/)

## License

MIT © 2026 Yorben Vander Sleyen
