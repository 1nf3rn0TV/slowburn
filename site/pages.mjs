// Every page's words. Rule of the house: only say what is true today.

export const faq = (k) => [
  ['Is Slowburn really free?', 'Yes, all of it. Bass boost, 8D, saved mixes and every other dial are in the one version there is. The code is open source under the MIT licence.'],
  ['How do I make a song slowed + reverb?', 'Play the song in your browser, click the Slowburn button in the toolbar and pick Slowed. That plays it at 0.82x with a medium room and a little extra bass. From there the speed, reverb and bass sliders are yours.'],
  ['Does it work on Spotify?', 'It is built to run on the Spotify web player at open.spotify.com, but that has not been confirmed with a signed-in account yet. The desktop and phone apps are out of reach for any browser extension.'],
  ['Why is only the speed changing on some sites?', 'Some sites serve their audio in a way that stops a page from processing it. Bandcamp is one. There, Slowburn changes the speed and says so in the panel, because forcing the rest would mute the song.'],
  ['Can I slow a song without making the voice deeper?', 'Yes. Open the Mixer and turn on Keep the key. The song gets slower and the pitch stays where it was. Leave it off for the classic slowed sound.'],
  ['Does it download or upload my music?', 'No. The sound is changed inside the tab while it plays. Nothing is recorded, saved or sent anywhere.'],
];

const acc = (k) => `<div class="faq">${faq(k).map(([q, a]) => `<details name="faq"><summary>${q}${k.icon('chevron-down')}</summary><p>${a}</p></details>`).join('')}</div>`;
const cap = (id, t) => `<kbd class="cap" data-cap="${id}">${t}</kbd>`;

export const pages = (k) => [
  {
    path: '', name: 'Slowburn', title: 'Slowed + Reverb Extension, Free for Chrome, Edge, Firefox',
    description: 'Slowburn is a free, open source slowed and reverb extension. Slow any song playing in your browser, add reverb, nightcore, 8D or bass boost, live.',
    body: (r) => `
<div class="hero"><div><h1><span>Slowed + reverb,</span><span><em>on any song.</em></span></h1>
<p class="lead">A free, open source extension that changes the song while it plays. Slowed, nightcore, 8D, muffled, bass boosted.</p>
<div class="acts">${k.main()}<a class="key key-dark" href="${k.REPO}">${k.icon('brand-github')}Source code</a></div></div>
${k.demo('slowed')}</div>

<section class="get rise" id="download" aria-label="Downloads"><div class="card">${k.downloads()}</div></section>

<section class="rise" id="sounds"><h2>Twelve sounds, one tap each</h2>
<p class="lead">Pick one and the demo plays it. The picture is Night Owl, the first song, measured after the effect.</p>
<div class="sounds"><div class="card sounds-list"><i class="sounds-pick"></i>${[{ id: 'original', name: 'Original', icon: 'music', hint: 'The song as it was made' }, ...k.presets].map((p) => `<button type="button" data-sound="${p.id}" data-title="${p.name}" aria-pressed="false">${k.icon(p.icon)}${p.name}</button>`).join('')}</div>
<figure class="spec"><img src="${r}spectra/original.webp" alt="Spectrogram of Night Owl, Original" width="960" height="420" loading="lazy" decoding="async" data-lit><canvas aria-hidden="true"></canvas><figcaption><b><span class="spec-name">Original</span><span class="spec-state" aria-hidden="true"><i>${k.icon('loader-2')}</i>${k.icon('check')}</span></b>Time runs right, pitch runs up, brighter is louder.</figcaption></figure></div></section>

<section class="rise" id="free"><h2>There is no Pro version</h2>
<p class="lead">Some extensions keep effects for a paid plan. Here, bass boost, 8D and saved mixes come with the download.</p>
<div class="free"><div class="card tall"><div><h3 class="h3">Every dial is yours</h3><p>Start from a preset, then bend it. Each of these is a slider.</p></div><dl class="dials">${[...new Set(k.params.map((p) => p.group))].map((g) => `<div><dt>${g}</dt>${k.params.filter((p) => p.group === g).map((p) => `<dd>${p.label}</dd>`).join('')}</div>`).join('')}</dl></div>
<div class="card"><h3 class="h3">Save your own mixes</h3><p>Name a sound you like and it waits in the Saved tab. As many as you want.</p></div>
<div class="card"><h3 class="h3">Hands on the keyboard</h3><ul class="caps"><li>${cap('alt', 'Alt')}${cap('shift', 'Shift')}${cap('s', 'S')}<span>on or off</span></li><li>${cap('alt', 'Alt')}${cap('shift', 'Shift')}${cap('comma', ',')}${cap('period', '.')}<span>slower, faster</span></li><li>${cap('alt', 'Alt')}${cap('shift', 'Shift')}${cap('p', 'P')}<span>next preset</span></li></ul></div>
<div class="card keep"><h3 class="h3">Please keep it free</h3><p>Slowburn is open source under the MIT licence. Use it, change it, build on it. I only ask that you don't put it behind a paywall. Nobody should have to pay to make a song sound good in their own headphones.</p></div></div></section>

<section class="light rise" id="light"><div><p class="big">${k.kb}<small> KB</small></p><h2>The whole download</h2></div>
<ul class="facts"><li>${k.icon('feather')}<div><b>It uses what the browser already has</b><p>No framework and no audio library. An effect you are not using is unplugged, and speed alone never touches the sound.</p></div></li>
<li>${k.icon('lock-open')}<div><b>It asks for little</b><p>It runs by itself on ${k.sites} music sites. Anywhere else, only in a tab where you open it.</p></div></li>
<li>${k.icon('code')}<div><b>You can check</b><p>No account, no analytics, no server. Read every line on <a href="${k.REPO}">GitHub</a>.</p></div></li></ul></section>

<section class="rise" id="where"><h2>Where it works</h2><div class="card works">
<div class="works-main"><h3 class="h3">Everything works on YouTube</h3><p>Tested on the live site. Other pages work too when their audio comes from the same site: open the panel there once.</p></div>
<div><h3>Speed only</h3><p>Bandcamp. Its audio server blocks effects, so Slowburn changes the speed and leaves the rest alone.</p></div>
<div><h3>Built for, not confirmed yet</h3><p>Spotify's web player, SoundCloud, Apple Music, Deezer, Tidal, Amazon Music, Audiomack, Mixcloud. If you try one, <a href="${k.REPO}/issues">tell us</a>.</p></div></div></section>

<section class="rise"><div class="card file"><div><h2>Got the file already?</h2><p class="lead">The maker does the same thing to an mp3 or wav of yours, and lets you download the result.</p></div><a class="key" href="${r}slowed-and-reverb-maker/">${k.icon('upload')}Open the maker</a></div></section>

<section class="ask rise" id="faq"><div><h2>Questions</h2><p class="lead">Something else? Ask on <a href="${k.REPO}/issues">GitHub</a>.</p></div>${acc(k)}</section>

<section class="review rise" id="review"><h2>Already using it?</h2><p class="lead">A review helps other people find it.</p><div data-stars></div></section>

<section class="end rise"><h2>Put it on and <em>slow down</em></h2><p class="lead">One download, no sign-up.</p><div class="acts">${k.main()}</div></section>`,
  },
  {
    path: 'slowed-and-reverb-maker/', name: 'Slowed and reverb maker', title: 'Slowed and Reverb Maker: Free, No Upload | Slowburn',
    description: 'Trim your own mp3 or wav, make it slowed + reverb, nightcore or 8D, and download it as WAV. Free, no account, and the file never leaves your device.',
    ld: [{ '@type': 'WebApplication', name: 'Slowburn slowed and reverb maker', applicationCategory: 'MultimediaApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } }],
    body: () => `
<div class="page page-grid"><article class="prose"><h1>Slowed and reverb maker</h1>
<p>Drop in a song you have, keep the part you want, pick a sound and download it as a WAV. The work happens in this tab, so your file is never uploaded.</p>
<label class="drop">${k.icon('upload')}<b>Choose a song</b><span>or drop it anywhere on this page</span><input type="file" accept="audio/*,video/mp4,.mp3,.m4a,.wav,.ogg,.flac"></label>
<div class="cut" hidden><div class="cut-head"><b class="cut-span"></b><button class="cut-reset" type="button" disabled>${k.icon('rotate')}Whole song</button><span class="cut-size">${k.icon('scissors')}<b class="cut-len"></b></span></div>
<div class="cut-box"><canvas></canvas><i role="slider" tabindex="0" aria-label="Start of the cut"></i><i role="slider" tabindex="0" aria-label="End of the cut"></i><div class="sl-tip" aria-hidden="true"><b></b></div></div></div>
<button class="key make-save" type="button" disabled>${k.icon('download')}Download WAV</button><p class="make-note" role="status">Pick a file to begin.</p>
<h2>What the settings do</h2>
<ul><li><b>Trim</b> with the two handles, or take the middle and slide the whole cut. When a handle is selected, the arrow keys move it a tenth of a second.</li><li><b>Slowed</b> plays the song at 0.82x, which also lowers the pitch, then adds a medium room.</li><li><b>Speed</b> changes both length and pitch, like a tape machine. <b>Keep the key</b> in the Mixer holds the pitch still.</li><li><b>Reverb</b> is how much of the room you hear. <b>Room size</b> is how long it rings.</li><li><b>Save</b> a mix here and it is there the next time you open this page.</li></ul>
<h2>Which files work</h2><p>Anything your browser can play: mp3, m4a, wav, ogg and flac in current versions of Chrome, Edge and Firefox. Long recordings need a lot of memory, so an hour-long mix may be too much for one tab.</p>
<h2>Before you share it</h2><p>Changing a song does not make it yours. If you want to post an edit, check that the artist or label allows it.</p></article>${k.demo('slowed', 'maker')}</div>`,
  },
  {
    path: 'youtube/', name: 'Slowed + reverb on YouTube', title: 'How to Play YouTube Slowed + Reverb, Live | Slowburn',
    description: 'Play any YouTube video slowed + reverb without hunting for a re-upload. Free extension for Chrome, Edge and Firefox, with speed, reverb and bass sliders.',
    body: (r) => `
<div class="page page-grid"><article class="prose"><h1>Slowed + reverb on YouTube</h1>
<p>YouTube has its own speed menu, but it holds the pitch still and has no reverb. That is why 0.75x there sounds slow and not <b>slowed</b>. Slowburn lets the pitch fall with the speed, like a record under your finger, and puts the song in a room.</p>
<div class="acts">${k.main()}</div>
<h2>Do it in three moves</h2><ol class="steps"><li><span>Install Slowburn. <a href="${r}install/">The install page</a> has the steps for your browser.</span></li><li><span>Open a video and press play.</span></li><li><span>Click the Slowburn button in the toolbar and choose Slowed.</span></li></ol>
<h2>Settings to try</h2><ul><li><b>Late night:</b> speed 0.82x, reverb 36%, bass +3 dB. This is the Slowed preset.</li><li><b>Barely slowed:</b> speed 0.92x, reverb 20%. Good for fast vocals that turn to mud lower down.</li><li><b>Far away:</b> speed 0.7x, reverb 48%, room size 74%. This is Super slowed.</li></ul>
<h2>What about YouTube's speed menu?</h2><p>Both work together. If you set 1.5x in YouTube's menu and 0.8x in Slowburn, the video runs at 1.2x. YouTube never finds out, so its player keeps behaving.</p>
<h2>And YouTube Music?</h2><p>Slowburn runs there too. It is the same kind of player, though we have only tested the main site so far.</p></article>${k.demo('slowed')}</div>`,
  },
  {
    path: 'nightcore/', name: 'Nightcore extension', title: 'Nightcore Extension: Speed Up Any Song | Slowburn',
    description: 'Turn any song in your browser into nightcore: faster, higher and brighter, live. Free and open source, with sped up and daycore presets too.',
    body: (r) => `
<div class="page page-grid"><article class="prose"><h1>Nightcore, on the song you have open</h1>
<p>Nightcore is a song played faster with its pitch left free to rise, so voices turn light and drums turn frantic. Slowburn does it live: press the preset and the track you are playing changes.</p>
<div class="acts">${k.main()}</div>
<h2>Nightcore, sped up, daycore</h2><ul><li><b>Nightcore</b> runs at 1.28x with a touch more treble. The pitch climbs a little over four semitones.</li><li><b>Sped up</b> runs at 1.15x. The voice is higher but still sounds like a person.</li><li><b>Daycore</b> goes the other way: 0.86x, deeper and calmer, with no reverb.</li></ul>
<h2>Faster without the high voice</h2><p>Turn on <b>Keep the key</b> in the Mixer and the song speeds up at its own pitch. To move the pitch and leave the speed alone, use the Pitch slider: it goes an octave each way.</p>
<h2>If it sounds harsh</h2><p>Bright recordings get sharp when they rise. Pull Treble down 2 or 3 dB, or stop at 1.2x.</p>
<p>Want a file to keep? The <a href="${r}slowed-and-reverb-maker/">maker</a> has the same preset and gives you a WAV.</p></article>${k.demo('nightcore')}</div>`,
  },
  {
    path: '8d-audio/', name: '8D audio extension', title: '8D Audio Extension for Any Song | Slowburn',
    description: 'Hear any song in your browser as 8D audio that circles your head. Free extension with an orbit slider, reverb and width. Headphones needed.',
    body: () => `
<div class="page page-grid"><article class="prose"><h1>8D audio for any song</h1>
<p>Put headphones on and press play in the panel. The song walks around your head, one lap about every nine seconds. Through speakers you will only hear it swap sides.</p>
<div class="acts">${k.main()}</div>
<h2>What 8D audio is</h2><p>There are no eight dimensions in it. It is a normal stereo song that moves: from ear to ear, a little darker and quieter when it passes behind you, with some reverb so your ears believe in a room.</p>
<h2>Shape the orbit</h2><ul><li><b>8D orbit</b> sets how far the sound travels. At 40% it sways, at 100% it goes all the way to each ear.</li><li><b>Reverb</b> and <b>Room size</b> set the space it moves through. Around 20% is enough.</li><li><b>Width</b> spreads the instruments. Too much of it makes the movement harder to follow.</li></ul>
<h2>Good to know</h2><p>8D mixes with everything else. Slow the song to 0.85x with the orbit on and you get slowed 8D, which nobody has to upload for you.</p></article>${k.demo('orbit')}</div>`,
  },
  {
    path: 'install/', name: 'Install Slowburn', title: 'Install Slowburn on Chrome, Edge or Firefox',
    description: 'How to install the free Slowburn slowed + reverb extension on Chrome, Edge and Firefox from the GitHub download, step by step.',
    body: () => `
<div class="page"><article class="prose wide"><h1>Install Slowburn</h1>
<p>The store pages are not live yet. Until they are, you install from the download, which takes about a minute. A copy installed this way does not update itself.</p>
<div class="duo">${[['chrome', 'chrome://extensions'], ['edge', 'edge://extensions']].map(([b, u]) => `<section class="card how" data-browser="${b}"><h2>${k.stores[b].name}</h2><ol class="steps"><li><span><a href="${k.file(b)}">Download slowburn-${b}.zip</a> and unzip it into a folder you will keep.</span></li><li><span>Open <button type="button" class="copy" data-copy="${u}">${u}</button> in a new tab.</span></li><li><span>Turn on <b>Developer mode</b>.</span></li><li><span>Click <b>Load unpacked</b> and choose the folder.</span></li><li><span>Pin Slowburn from the puzzle menu so the button stays in reach.</span></li></ol></section>`).join('')}
<section class="card how" data-browser="firefox"><h2>Firefox</h2><p>Firefox only keeps add-ons that Mozilla has signed. Until that is done, this install lasts until you close the browser.</p><ol class="steps"><li><span><a href="${k.file('firefox')}">Download slowburn-firefox.zip</a>. No need to unzip it.</span></li><li><span>Open <button type="button" class="copy" data-copy="about:debugging#/runtime/this-firefox">about:debugging#/runtime/this-firefox</button> in a new tab.</span></li><li><span>Click <b>Load Temporary Add-on</b> and choose the zip.</span></li></ol></section>
<div class="after"><h2>Then</h2><p>Play a song, click the Slowburn button and pick a sound. If a tab was already open before you installed, open the panel there once and it will catch up.</p>
<h2>Something is off?</h2><p>Open an <a href="${k.REPO}/issues">issue on GitHub</a> with the site and your browser.</p></div></div></article></div>`,
  },
  {
    path: 'privacy/', name: 'Privacy', title: 'Privacy | Slowburn',
    description: 'What Slowburn stores, what it can see and what it sends. Short version: your settings stay in your browser and nothing is sent.',
    body: () => `
<div class="page"><article class="prose wide"><h1>Privacy</h1><p>Last changed 26 December 2026.</p>
<div class="duo"><div><h2>The extension</h2><ul><li><b>Stores:</b> whether it is on, your current mix and the mixes you save. They stay in your browser's extension storage and go when you uninstall it.</li><li><b>Sees:</b> the player on the music sites it runs on, and the title, artist and cover that site shows. It uses them to draw the panel while it is open, and keeps none of it.</li><li><b>Sends:</b> nothing to us or anyone else. There is no server, account, analytics or advertising. When the panel shows a cover, your browser loads that picture from the music site's own address.</li></ul></div>
<div><h2>Its permissions</h2><ul><li><b>storage</b> keeps your settings.</li><li><b>activeTab</b> and <b>scripting</b> let it start in the tab you are looking at when you open the panel there.</li><li><b>Access to ${k.sites} music sites</b> lets it work there without being asked each time.</li></ul></div>
<div><h2>This website</h2><ul><li>No cookies, no analytics, and nothing loaded from other companies.</li><li>Mixes you save in the demo are kept in this browser's local storage.</li><li>Files you open in the maker are read by this tab and never uploaded.</li><li>The site is hosted on GitHub Pages. GitHub logs visitor IP addresses for security, as <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">its privacy statement</a> explains.</li></ul></div>
<div><h2>Questions</h2><p>Open an <a href="${k.REPO}/issues">issue on GitHub</a>.</p></div></div></article></div>`,
  },
  {
    path: '404.html', name: 'Not found', hidden: true, title: 'Page not found | Slowburn', description: 'This page does not exist.',
    body: (r) => `<div class="page end" style="padding-block:18vh"><h1>Nothing is playing here</h1><p class="lead">This page does not exist, or it moved.</p><div class="acts"><a class="key" href="${r}">Back to Slowburn</a></div></div>`,
  },
];
