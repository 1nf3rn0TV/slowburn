<h1 align="center">Slowburn</h1>
<p align="center">Slowed + reverb, nightcore, 8D and bass boost for the song playing in your browser.<br>Free, open source, for Chrome, Edge and Firefox.</p>
<p align="center">
  <a href="https://github.com/1nf3rn0TV/slowburn/releases/latest/download/slowburn-chrome.zip"><b>Download for Chrome</b></a> &nbsp;|&nbsp;
  <a href="https://github.com/1nf3rn0TV/slowburn/releases/latest/download/slowburn-edge.zip"><b>Edge</b></a> &nbsp;|&nbsp;
  <a href="https://github.com/1nf3rn0TV/slowburn/releases/latest/download/slowburn-firefox.zip"><b>Firefox</b></a> &nbsp;|&nbsp;
  <a href="https://1nf3rn0tv.github.io/slowburn/">Try it on the website</a>
</p>

![The Slowburn panel next to the words slowed + reverb, on any song](site/public/og.png)

## What it does

- **Twelve presets:** Slowed, Super slowed, Daycore, Nightcore, Sped up, 8D, Muffled, Bass boost, Lo-fi, Vaporwave, Underwater, Karaoke.
- **Sixteen sliders:** speed, pitch, reverb, room size, echo, 8D orbit, width, bass, treble, muffle, drive, vocal cut, tape wobble, vinyl crackle, tremolo and volume. *Keep the key* slows a song without deepening it.
- **Your own mixes:** save as many as you like.
- **Shortcuts:** `Alt+Shift+S` on or off, `Alt+Shift+,` and `Alt+Shift+.` slower and faster, `Alt+Shift+P` next preset.
- **A maker for files:** [drop in a song](https://1nf3rn0tv.github.io/slowburn/slowed-and-reverb-maker/), download it as WAV. Nothing is uploaded.

There is no paid version, account, analytics or server.

## If you paywall this, shame on you

Take it. Fork it, rename it, rip it apart, put it in your own thing. That's what open source is for.

But don't you dare stick a price on it. And I'm not saying that because it's my work, I really don't care about that. Look at what you'd be charging for: a song, slower, with some reverb. The browser can already do it. Someone's in bed at 3am, they just want their song to hit a bit harder, and you turn up asking for a card number? That's a hateful thing to do to people.

**Nobody should have to pay to make a song sound nice in their own headphones.**

Yes, the [MIT licence](LICENSE) lets you sell it. It also lets me think less of you.

[Yume](https://flamy.lol/0)

## Install

The store pages are not live yet, so for now you install from the download. The [install page](https://1nf3rn0tv.github.io/slowburn/install/) has the same steps with links.

**Chrome and Edge:** unzip the file, open `chrome://extensions` or `edge://extensions`, turn on Developer mode, click *Load unpacked* and choose the folder.

**Firefox:** open `about:debugging#/runtime/this-firefox`, click *Load Temporary Add-on* and choose the zip. Firefox drops it when it closes, until Mozilla has signed the add-on.

## Where it works

| Site | Status |
| --- | --- |
| YouTube | Everything works. Tested on the live site in Chromium. |
| Bandcamp | Speed only. Its audio server blocks effects, and the panel says so. |
| Spotify web player, SoundCloud, Apple Music, Deezer, Tidal, Amazon Music, Audiomack, Mixcloud, YouTube Music | Built for, not confirmed yet. [Tell us how it goes](https://github.com/1nf3rn0TV/slowburn/issues/new/choose). |
| Any other page | Open the panel there once. Speed always works, effects need audio the page is allowed to process. |

## How it works

A small script finds the players on the page, including ones that are never added to it, and changes their playback rate with pitch correction off, which is what makes slowed audio sound slowed. Effects run in the browser's own Web Audio nodes, and only the ones in use are connected. If you set only the speed, the audio is never touched.

When a site serves audio in a way that forbids processing, Slowburn stops at the speed. Routing that audio through an effect would silence it.

```
src/core         the sound engine, the presets and the panel, shared by everything
src/extension    what makes it an extension: manifest, page scripts, popup
site             the website, which runs the same engine and panel
scripts          builds, icons, pictures, the demo song
test             sound measurements, the installed extension, the website
```

## Build it

```sh
npm ci
npm run build        # dist/chrome, dist/edge, dist/firefox and their zips
npm run build:site   # dist/site
npm test             # needs Chromium: set CHROMIUM to its path if it isn't found
```

Use Node 24 and the lockfile (`npm ci`) and the zips come out byte for byte the same as the ones in the release, on Windows and Linux. Everything needed is in this repository.

`npm run lint:firefox` runs Mozilla's checks, and `node test/firefox.mjs <path to firefox>` tries the add-on in a real Firefox.

## Credits

Made by [Yume](https://flamy.lol/0). Code under the [MIT licence](LICENSE). Icons from [Tabler](https://tabler.io/icons) (MIT). Type set in Unbounded and Nunito (SIL Open Font License). The demo song, *Pilot Light*, was written by a script in this repository and is CC0.
