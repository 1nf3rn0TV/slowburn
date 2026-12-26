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

Start at https://addons.mozilla.org/developers/addon/submit/distribution. In the order the form asks:

| Question | Answer |
| --- | --- |
| How to distribute | On this site |
| Upload | `dist/slowburn-firefox.zip` |
| Platforms | Firefox. Leave Firefox for Android unticked: it was never tried there. |
| Name, summary, description | The texts above. The form reads Markdown, so the capital headings become bold ones. |
| Address | `slowburn-slowed-reverb` |
| Experimental / requires payment | Leave both unticked |
| Category | Photos, Music & Videos |
| Support email | Leave empty, it would be public |
| Support website | https://github.com/1nf3rn0TV/slowburn/issues |
| Licence | MIT |
| Privacy policy | Leave unticked. Mozilla asks for one only when data leaves the device, and none does. |
| After Submit Version: do you need to submit source code? | Yes, `dist/slowburn-source.zip` |
| After that, Manage Listing, Images | The icon and the three pictures, each with a caption |

**Notes for the reviewer:**

> The code is bundled and minified with esbuild. The source archive rebuilds to a byte-identical zip: with Node 24, run `npm ci`, then `npm run build`. The result is `dist/slowburn-firefox.zip`. Public source: https://github.com/1nf3rn0TV/slowburn
>
> page.js runs in the page's own world because players on these sites are often created with new Audio() and never added to the page. It finds the player, changes its speed and routes it through Web Audio. It sends nothing over the network. The panel reads the song's title, artist and cover from the page to display them.
>
> To test: play any YouTube video, open the panel from the toolbar, choose Slowed.

Make the source archive from the same commit: `git archive --format=zip -o dist/slowburn-source.zip HEAD`

Version 1.0.1 was submitted on 26 December 2026: https://addons.mozilla.org/developers/addon/slowburn-slowed-reverb/edit

## After approval

Put the store address in `site/stores.json` and push. The website swaps its download buttons for that store by itself.
