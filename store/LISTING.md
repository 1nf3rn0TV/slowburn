# Store listings

Everything a store form asks for. The zips come from `npm run build`.

## All three stores

**Name:** Slowburn: Slowed + Reverb, Nightcore, 8D

**Short description:** Slowed + reverb, nightcore, 8D, bass boost and more on any song you play in your browser. Free and open source.

**Category:** Entertainment (Chrome, Edge), Photos, Music & Videos (Firefox)

**Website:** https://1nf3rn0tv.github.io/slowburn/
**Support:** https://github.com/1nf3rn0TV/slowburn/issues
**Privacy policy:** https://1nf3rn0tv.github.io/slowburn/privacy/

**Pictures:** `1-presets.png`, `2-mixer.png`, `3-nightcore.png` (1280 x 800), `tile-440x280.png`, and `src/extension/icons/128.png`

**Full description:**

> Slowburn changes the song that is playing in your tab. Press play on a song, open the panel, pick a sound.
>
> TWELVE PRESETS
> Slowed, Super slowed, Daycore, Nightcore, Sped up, 8D, Muffled, Bass boost, Lo-fi, Vaporwave, Underwater and Karaoke.
>
> SIXTEEN SLIDERS
> Speed, pitch, reverb, room size, echo, 8D orbit, width, bass, treble, muffle, drive, vocal cut, tape wobble, vinyl crackle, tremolo and volume. Turn on Keep the key to slow a song without making the voice deeper.
>
> YOUR OWN MIXES
> Save the sounds you like and bring them back with one click.
>
> SHORTCUTS
> Alt+Shift+S turns it on or off, Alt+Shift+comma and period change the speed, Alt+Shift+P goes to the next preset.
>
> FREE AND OPEN SOURCE
> There is no paid version, no account and no tracking. The code is on GitHub under the MIT licence.
>
> GOOD TO KNOW
> Some sites serve audio in a way that stops extensions from adding effects. Bandcamp is one. There, Slowburn changes the speed and tells you so. Slowburn does not download or record music.

## Chrome Web Store and Edge Add-ons

**Single purpose:** Change how the music playing in a browser tab sounds.

| Permission | Why |
| --- | --- |
| `storage` | Keeps whether Slowburn is on, the current mix and saved mixes on the device. |
| `activeTab` | Lets it work in the current tab when the user opens the panel on a site outside the built-in list. |
| `scripting` | Starts the player script in that tab after the user opens the panel. |
| Host access to 11 music sites | Finds the site's audio player and applies the chosen sound. It must be there before the player starts, because players are often created out of the page's reach. |

**Remote code:** No.
**Data collected:** None. Tick no category, then the three certifications.

## Firefox Add-ons

**Licence:** MIT
**Data collection:** None (also declared in the manifest)

**Notes for the reviewer:**

> The code is bundled with esbuild and minified. To reproduce the zip with Node 24: `npm ci`, then `npm run build`. The result is `dist/slowburn-firefox.zip`. Source: https://github.com/1nf3rn0TV/slowburn
> page.js runs in the page's own world because players on these sites are often created with `new Audio()` and never added to the page. It reads the player and the media session title, and sends nothing over the network.
> To test: play any YouTube video, open the panel, choose Slowed.

Upload the repository as the source archive: `git archive --format=zip -o dist/slowburn-source.zip HEAD`

## After approval

Put the store address in `site/stores.json` and push. The website swaps its download buttons for that store by itself.
