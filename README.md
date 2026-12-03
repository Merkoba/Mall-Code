# Mall Code

![Mall Code](server/img/image.jpg)

**A Morse Code MMO & Cosmic Telegraph.**

Mall Code is a real-time multiplayer Morse code world built on a simple premise: **high-effort, low-throughput communication**. Because every dit, dah, and gap takes real time and skill to key, the noise falls away and every completed word carries weight.

Drop into a zone to practice Morse code, lurk and listen to skilled operators, encounter strangers with distinct tones and colors, hunt secret zones, fight off jammers, or wire words directly into real-world automations.

---

## How It Works

### 234 Zones (`A1` – `Z9`)
Every public zone combines a **letter** (`A–Z`) and a **speed number** (`1–9`), such as `A2`, `K4`, `V9`, `F3`, or `T8`:
- **Letter** defines the channel and its procedural visual theme.
- **Number** sets the keying speed — from `1` (~5 WPM, forgiving for beginners) up to `9` (~35 WPM, veteran pace).

Beginners and fast operators naturally separate by speed, while anyone can tune into higher-speed zones to listen and learn by ear.

### Secret Zones & Anomalies
Keying certain hidden words unlocks permanent **sekrit zones** that stay available on your Zone Map. During normal play, transmissions can also stochastically tear open temporary **anomaly zones** announced across the network.

![Zone Map](server/img/zones.png)

### Zone Memory, Echoes & Jammers
- **Memory & Echoes**: Zones remember recently keyed words and drift ambient Markov-chain ticker transmissions across the screen.
- **Jammers**: Automated jammers occasionally seize control of a zone. Tuners can cooperatively fight them off by keying combat words (`boom`, `pulse`, `shock`, `flare`, `crash`), while ordinary words heal them.
- **Tuner Identity**: Every connected tuner gets a generated handle, color, and pitch so group conversations are readable and audible at a glance.

---

## Features

- **Straight Key, Iambic & Bug Modes**: Key with mouse, touch, keyboard, or iambic paddles (`LCtrl`/`RCtrl`, `Z`/`X`, `Left`/`Right`), plus customizable settings via an in-app TOML editor.
- **11 Morse Scripts + Prosigns**: Latin, Greek, Cyrillic, Hebrew, Arabic, Persian, Devanagari, Korean, Thai, Wabun (Japanese), and Esperanto.
- **Procedural Visuals & Audio**: Seeded Three.js particle fields per zone and Web Audio synthesis for keying tones, warps, joins, and departures.
- **Timing Enforcement & Anti-Spam**: Adaptive keyer timing paired with server-side duration checks, turn-taking channel locks, and automated anti-spam bans.
- **Zero-Framework Architecture**: Lightweight vanilla HTML/CSS/JS frontend with a Node.js + WebSocket (`ws`) backend.

---

## Programmable Actions

Mall Code can act as a tactile, semi-secure trigger interface — executing local commands or custom JavaScript callbacks whenever specific words or raw Morse sequences are keyed in specific (or any) zones.

Create `server/action_funcs.js` and register hooks using `Actions`:

```js
// Register functions in server/action_funcs.js
// Optional argument object supports `lock` (cooldown in seconds to prevent spam; default: 10)

Actions.register_word(`j4`, `hi`, (ws, zone, value) => {
  Actions.execute_command(`notify-send hello`)
})

Actions.register_code(`k3`, `..-..`, (ws, zone, value) => {
  Actions.execute_command(`unlock computer`)
})

Actions.register_word(`any`, `rec`, (ws, zone, value) => {
  Actions.execute_command(`capture video`)
}, {lock: 60})

// Run on any completed word in any zone
Actions.register_global_word((ws, zone, value) => {
  Actions.execute_command(`notify-send word`)
}, {lock: 3})

// Run on any completed Morse sequence in any zone
Actions.register_global_code((ws, zone, value) => {
  Actions.execute_command(`notify-send code`)
}, {lock: 3})
```

---

## Bluesky Broadcasts

Mall Code can automatically broadcast whitelisted words keyed in public zones to Bluesky (secret zones are never posted).

![Bluesky Posts](server/img/posts.png)

1. Create `server/post_words.txt` (one word per line), or start from the default list:
   ```bash
   cp server/post_words_default.txt server/post_words.txt
   ```
2. Create `server/creds.json` with your Bluesky handle and app password:
   ```json
   {
     "bluesky_handle": "your-handle.bsky.social",
     "bluesky_password": "your-app-password"
   }
   ```

The server reloads `post_words.txt` automatically every 60 seconds.

---

## Self-Hosting & Installation

**Requirements:** Node.js (v18+ recommended).

```bash
git clone https://github.com/Merkoba/Mall-Code.git
cd Mall-Code
npm install

# Build the Markov echo corpus (server/corpus.json) from server/corpus.txt
node server/build_corpus.js

# Start the server (defaults to http://localhost:3773)
./run.sh
```

For production deployments, run `server/server.js` behind a reverse proxy (with WebSocket upgrade support) and a process manager such as `pm2`.

### Configuration

All runtime configs live in `server/` and are ignored by Git so your deployment's secrets stay private:

| File / Env Var | Purpose |
| :--- | :--- |
| `PORT` | HTTP/WebSocket port (default: `3773`) |
| `TRUST_PROXY` | Set to `1` or `true` when behind a reverse proxy so `X-Real-IP` / `X-Forwarded-For` are used for client IPs |
| `COOKIE_SECRET` | Optional secret for signing session cookies (auto-generated and saved in `server/data.json` if unset) |
| `ADMIN_PASS` or `server/admin.json` | Admin password (`{"admin_password": "..."}`) for moderation commands (disabled if unset) |
| `server/sekrits.json` | Secret zone definitions (`[{"word": "...", "zone": "...", "speed": 6}]`), hot-reloaded on save |
| `server/action_funcs.js` | Custom word/code trigger hooks |
| `server/post_words.txt` & `server/creds.json` | Bluesky broadcast whitelist and credentials |
| `server/data.json` | Auto-generated persistence for zone words, jammers, and unlocked secret zones |

---

## Philosophy & Ideas

For deeper thoughts on high-effort communication, hardware keyers, zone rituals, and emergent uses of Mall Code, read [theory.md](theory.md).

> *Invest in Mall Code to put a network-enabled Morse code communication system in all living rooms and airplanes.*

---

## License

Mall Code is **dual-licensed**:

### 1. Open Source — GNU AGPLv3
Mall Code is free and open-source software licensed under the **GNU Affero General Public License v3.0** ([LICENSE](LICENSE)).

You are free to use, study, modify, and self-host it. If you distribute a modified version or run a modified instance over a network for others to interact with, you **must** release your full modified source code under the AGPL-3.0 license.

### 2. Commercial License
If you wish to host a modified proprietary instance, integrate Mall Code into a closed-source product, or deploy it commercially (e.g., for venues, interactive installations, escape rooms, events, or organizations) without the source-disclosure obligations of AGPL-3.0, a **commercial license** is available.

To inquire about commercial licensing or custom deployments, contact **Merkoba** via [GitHub](https://github.com/Merkoba/Mall-Code).
