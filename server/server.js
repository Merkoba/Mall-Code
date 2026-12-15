const App = {}
App.i = {}

App.i.path = require(`path`)
App.i.fs = require(`fs`)
App.i.crypto = require(`crypto`)
App.i.markov = require(`markov-strings`).default
App.dirname = __dirname
App.express = require(`express`)
App.app = App.express()
const http = require(`http`)
const WebSocket = require(`ws`)
App.WebSocket = WebSocket
App.server = http.createServer(App.app)
App.wss = new WebSocket.Server({server: App.server, maxPayload: 4096})
App.shared = require(`./js/main/shared.js`)
App.actions = require(`./actions.js`)

App.i.fs.readdirSync(App.i.path.join(__dirname, `modules`)).forEach(file => {
  if (file.endsWith(`.js`)) {
    require(`./modules/${file}`)(App)
  }
})

App.zone_states = {}
App.next_client_id = 1
App.words = new Set()
App.sekrits = {}
App.block_seconds = 60
App.spam_limit = 10
App.blocked_ips = {}
App.transmission_limit = 60
App.soft_block_seconds = 10
App.zone_data_changed = false
App.save_data_interval = 2 * 1000
App.max_words = 10
App.enable_zone_words = true
App.user_sekrits = {}
App.max_connections_per_ip = 3
App.max_info_per_minute = 20
App.max_echo_length = 1024
App.echo_chance = 20
App.admin_pass = process.env.ADMIN_PASS || null
App.trust_proxy = (process.env.TRUST_PROXY === `1`) || (process.env.TRUST_PROXY === `true`)
App.cookie_secret = null

App.messages = [
  {
    words: [`HELP`, `SOS`],
    text: `https://www.youtube.com/watch?v=spdfnqS3bDg`,
    pissed: true,
  },
  {
    words: [`TEST`],
    text: `https://www.newgrounds.com/portal/view/803018`,
    pissed: true,
  },
]

App.word_match = (word) => {
  return App.words.has(word.toLowerCase())
}

App.get_last_username = (zone) => {
  let z_state = App.zone_states[zone]
  return z_state.last_active_ws ? z_state.last_active_ws.username : ``
}

App.get_cookie_secret = () => {
  if (process.env.COOKIE_SECRET) {
    return process.env.COOKIE_SECRET
  }

  if (!App.cookie_secret) {
    App.cookie_secret = App.i.crypto.randomBytes(32).toString(`hex`)
    App.zone_data_changed = true
  }

  return App.cookie_secret
}

App.sign_cookie_value = (value) => {
  let str = String(value)
  let sig = App.i.crypto.createHmac(`sha256`, App.get_cookie_secret()).update(str).digest(`hex`).slice(0, 32)
  return `${str}.${sig}`
}

App.verify_cookie_value = (raw) => {
  if (typeof raw !== `string`) {
    return null
  }

  let dot = raw.lastIndexOf(`.`)

  if (dot <= 0) {
    return null
  }

  let value = raw.slice(0, dot)
  let sig = raw.slice(dot + 1)
  let expected = App.i.crypto.createHmac(`sha256`, App.get_cookie_secret()).update(value).digest(`hex`).slice(0, 32)

  if (sig.length !== expected.length) {
    return null
  }

  let sig_buf = Buffer.from(sig, `utf8`)
  let exp_buf = Buffer.from(expected, `utf8`)

  if (!App.i.crypto.timingSafeEqual(sig_buf, exp_buf)) {
    return null
  }

  return value
}

App.extract_cookie = (cookie_header, name) => {
  if (!cookie_header || (typeof cookie_header !== `string`)) {
    return null
  }

  let parts = cookie_header.split(`;`)

  for (let part of parts) {
    let idx = part.indexOf(`=`)

    if (idx === -1) {
      continue
    }

    if (part.slice(0, idx).trim() === name) {
      return part.slice(idx + 1).trim()
    }
  }

  return null
}

App.setup_server = () => {
  App.app.use((req, res, next) => {
    let raw_cookie = App.extract_cookie(req.headers.cookie, `date_join`)
    let verified = App.verify_cookie_value(raw_cookie)

    if (!verified) {
      let signed = App.sign_cookie_value(Date.now().toString())
      res.cookie(`date_join`, signed, {maxAge: 10 * 365 * 24 * 60 * 60 * 1000, httpOnly: true, sameSite: `lax`})
    }

    next()
  })

  for (let dir of [`css`, `js`, `img`, `fonts`]) {
    App.app.use(`/${dir}`, App.express.static(App.i.path.join(__dirname, dir)))
  }

  App.app.get(`/`, (req, res) => {
    res.sendFile(App.i.path.join(__dirname, `./index.html`))
  })
}

App.start_server = () => {
  let port = process.env.PORT || 3773

  App.server.listen(port, () => {
    console.log(`Mall Code server running on http://localhost:${port}`)
  })

  setInterval(() => {
    let now = Date.now()

    for (let ip in App.blocked_ips) {
      if (now > App.blocked_ips[ip]) {
        delete App.blocked_ips[ip]
      }
    }

    App.check_expired_sekrits()

    App.sockets().forEach((ws) => {
      if (!ws.is_alive) {
        return ws.terminate()
      }

      ws.is_alive = false
      ws.ping()
    })
  }, 30 * 1000)

  setInterval(() => {
    if (App.zone_data_changed) {
      App.zone_data_changed = false

      try {
        App.save_zone_data()
      }
      catch (err) {
        App.zone_data_changed = true
        console.error(`Error saving data.json:`, err)
      }
    }
  }, App.save_data_interval)

  App.i.fs.watch(__dirname, (event, filename) => {
    if (filename === `sekrits.json`) {
      App.get_sekrits()
    }
    else if (filename === `admin.json`) {
      App.get_admin_data()
    }
  })

  App.i.fs.watch(App.i.path.join(__dirname, `..`), (event, filename) => {
    if (filename === `package.json`) {
      App.get_version()
    }
  })
}

App.get_version()
App.get_words()
App.get_zone_data()
App.get_sekrits()
App.get_admin_data()
App.setup_sockets()
App.setup_server()
App.start_anti_spam()
App.setup_markov()
App.setup_bundler()
App.start_server()