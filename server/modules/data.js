module.exports = (App) => {
  App.get_version = () => {
    try {
      App.package = JSON.parse(App.i.fs.readFileSync(App.i.path.join(App.dirname, `../package.json`), `utf8`))
      App.version = App.package.version || `0.0.0`
    }
    catch (err) {
      App.version = `0.0.0`
    }
  }

  App.get_words = () => {
    try {
      let data = App.i.fs.readFileSync(App.i.path.join(App.dirname, `words.txt`), `utf8`)

      data.split(`\n`).forEach(line => {
        let word = line.trim()

        if (word) {
          App.words.add(word)
        }
      })

      console.log(`Loaded ${App.words.size} words.`)
    }
    catch (err) {
      console.error(`Error loading words.txt:`, err)
    }
  }

  App.get_sekrits = () => {
    try {
      let file = App.i.path.join(App.dirname, `sekrits.json`)

      if (!App.i.fs.existsSync(file)) {
        throw new Error(`sekrits.json is missing!`)
      }

      // Build the new map fully before replacing the current one.
      // The watcher can fire mid-write, and a failed parse must not
      // wipe the sekrits and anomalies that are already loaded
      let data = JSON.parse(App.i.fs.readFileSync(file, `utf8`))
      let sekrits = {}

      data.forEach(s => {
        if (s.word && s.zone) {
          sekrits[String(s.zone).toUpperCase()] = {
            word: String(s.word).toUpperCase(),
            zone: String(s.zone).toUpperCase(),
            speed: s.speed || App.shared.default_sekrit_speed,
          }
        }
      })

      for (let z in App.sekrits) {
        if (App.sekrits[z].expires && !sekrits[z]) {
          sekrits[z] = App.sekrits[z]
        }
      }

      App.sekrits = sekrits

      for (let user in App.user_sekrits) {
        for (let user_zone of App.user_sekrits[user]) {
          if (!App.sekrits[user_zone]) {
            App.user_sekrits[user].delete(user_zone)
            App.zone_data_changed = true
          }
        }
      }

      for (let zone in App.zone_data) {
        if (!App.is_public_zone(zone) && !App.sekrits[zone]) {
          delete App.zone_data[zone]
          App.zone_data_changed = true
        }
      }

      for (let zone in App.zone_states) {
        if (!App.is_public_zone(zone) && !App.sekrits[zone]) {
          delete App.zone_states[zone]
        }
        else {
          App.zone_states[zone].settings = App.get_speed(zone)
        }
      }

      App.open_sockets().forEach(c => {
        if (!App.is_public_zone(c.zone) && !App.sekrits[c.zone]) {
          App.go_to_zone(c, App.default_zone())
        }
      })
    }
    catch (err) {
      console.error(`Error loading sekrits.`, err)
    }
  }

  App.get_zone_data = () => {
    App.zone_data = {}
    App.data_file = App.i.path.join(App.dirname, `data.json`)

    try {
      if (App.i.fs.existsSync(App.data_file)) {
        let parsed = JSON.parse(App.i.fs.readFileSync(App.data_file, `utf8`))

        if (parsed.zones) {
          App.zone_data = parsed.zones

          for (let user in parsed.sekrits) {
            App.user_sekrits[user] = new Set(parsed.sekrits[user])
          }

          if (typeof parsed.cookie_secret === `string`) {
            App.cookie_secret = parsed.cookie_secret
          }
        }
        else {
          App.zone_data = parsed
        }
      }
    }
    catch (err) {
      console.error(`Error loading data.json:`, err)

      // Keep the unreadable file around, the next save would overwrite it
      try {
        App.i.fs.copyFileSync(App.data_file, `${App.data_file}.corrupt`)
      }
      catch (err_2) {
        // Nothing to preserve
      }
    }
  }

  App.save_zone_data = () => {
    let sekrits_to_save = {}

    for (let user in App.user_sekrits) {
      sekrits_to_save[user] = Array.from(App.user_sekrits[user])
    }

    let data_to_save = {
      zones: App.zone_data,
      sekrits: sekrits_to_save,
      cookie_secret: App.get_cookie_secret(),
    }

    // Write to a temp file and rename, so a crash mid-write can't corrupt data.json
    let tmp_file = `${App.data_file}.tmp`
    App.i.fs.writeFileSync(tmp_file, JSON.stringify(data_to_save, null, 2), `utf8`)
    App.i.fs.renameSync(tmp_file, App.data_file)
  }

  App.get_admin_data = () => {
    App.admin_pass = process.env.ADMIN_PASS || null

    try {
      let file = App.i.path.join(App.dirname, `admin.json`)
      if (App.i.fs.existsSync(file)) {
        let data = JSON.parse(App.i.fs.readFileSync(file, `utf8`))
        if (data.admin_password) {
          App.admin_pass = data.admin_password
        }
      }
    }
    catch (err) {
      console.error(`Error loading admin.json:`, err)
    }
  }
}