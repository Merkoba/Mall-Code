module.exports = (App) => {
  App.min_word_length = 3
  App.max_word_length = 64

  App.on_down = (ws, data, z_state) => {
    if (z_state.is_pressed) {
      return
    }

    let now = Date.now()
    z_state.is_pressed = true
    z_state.press_start_time = now
    clearTimeout(z_state.letter_timeout)
    clearTimeout(z_state.word_timeout)
    z_state.min_word_time = 0

    let gap = typeof data.gap === `number` ? data.gap : 0

    ws.unit_duration = App.shared.process_gap(gap, ws.unit_duration, z_state.current_sequence.length, z_state.settings)
    let msg_down = JSON.stringify({type: `DOWN`, username: ws.username})

    App.zone_sockets(ws.zone).forEach((client) => {
      if (client !== ws) {
        client.send(msg_down)
      }
    })
  }

  App.on_up = (ws, data, z_state) => {
    if (z_state.last_active_ws && (z_state.last_active_ws !== ws)) {
      return
    }

    if (!z_state.is_pressed) {
      return
    }

    let now = Date.now()
    z_state.is_pressed = false
    z_state.last_up_time = now

    if (z_state.press_start_time) {
      let duration = typeof data.duration === `number` ? data.duration : 0

      let res = App.shared.process_duration(duration, ws.unit_duration, z_state.current_sequence, z_state.settings)
      ws.unit_duration = res.unit_duration

      if ((typeof data.sequence === `string`) && /^[.-]{1,15}$/.test(data.sequence) && (data.sequence.length <= (z_state.current_sequence.length + 1))) {
        z_state.current_sequence = data.sequence
      }
      else {
        z_state.current_sequence = res.sequence
      }

      if ((typeof data.script === `string`) && Object.hasOwn(App.shared.dictionaries, data.script)) {
        z_state.current_script = data.script
      }

      let msg_up = JSON.stringify({type: `UP`, username: ws.username, sequence: z_state.current_sequence, script: z_state.current_script || App.shared.default_script})

      App.zone_sockets(ws.zone).forEach((client) => {
        if (client !== ws) {
          client.send(msg_up)
        }
      })

      let min_u = z_state.settings.unit_duration * 0.8
      let required_time = 0

      for (let i = 0; i < z_state.current_sequence.length; i++) {
        let char = z_state.current_sequence[i]

        if (char === `.`) {
          required_time += min_u
        }
        else if (char === `-`) {
          required_time += min_u * 3
        }
      }

      if (z_state.current_sequence.length > 1) {
        required_time += (z_state.current_sequence.length - 1) * min_u
      }

      let server_elapsed = now - (z_state.control_start_time || now)
      let deficit = Math.max(0, required_time - server_elapsed)
      let min_letter_gap = Math.floor(min_u * z_state.settings.letter_mult * 0.5)
      z_state.min_letter_time = Math.max((z_state.control_start_time || now) + required_time, now + min_letter_gap)
      let letter_delay = (ws.unit_duration * z_state.settings.letter_mult) + 250 + deficit + 1500
      z_state.letter_timeout = setTimeout(() => App.resolve_letter(ws.zone), letter_delay)
    }
  }

  App.on_client_letter = (ws, data, z_state) => {
    if (z_state.last_active_ws !== ws) {
      return
    }

    if (!z_state.current_sequence) {
      return
    }

    let now = Date.now()

    if (z_state.min_letter_time && (now < z_state.min_letter_time)) {
      clearTimeout(z_state.letter_timeout)
      z_state.letter_timeout = setTimeout(() => App.resolve_letter(ws.zone), z_state.min_letter_time - now)
      return
    }

    clearTimeout(z_state.letter_timeout)
    z_state.min_letter_time = 0

    // Verify the sequence before resolving
    App.actions.check_code(ws, ws.zone, z_state.current_sequence)
    let letter = App.shared.get_letter(z_state.current_script, z_state.current_sequence)

    if ((letter !== ``) && (z_state.letters.length < App.max_word_length)) {
      z_state.letters.push(letter)
    }

    let msg_letter = JSON.stringify({type: `LETTER`, username: ws.username, letter})

    App.zone_sockets(ws.zone).forEach((c) => {
      c.send(msg_letter)
    })

    z_state.current_sequence = ``
    z_state.control_start_time = now

    let unit = ws.unit_duration || z_state.settings.unit_duration
    let min_word_gap = Math.floor(z_state.settings.unit_duration * 0.8 * z_state.settings.word_mult * 0.5)
    z_state.min_word_time = now + min_word_gap
    let word_delay = (unit * z_state.settings.word_mult) + 250 + 1500
    clearTimeout(z_state.word_timeout)
    z_state.word_timeout = setTimeout(() => App.resolve_word(ws.zone), word_delay)
  }

  App.on_client_word = (ws, data, z_state) => {
    if (z_state.last_active_ws !== ws) {
      return
    }

    if (z_state.current_sequence || !z_state.letters.length) {
      return
    }

    let now = Date.now()

    if (z_state.min_word_time && (now < z_state.min_word_time)) {
      clearTimeout(z_state.word_timeout)
      z_state.word_timeout = setTimeout(() => App.resolve_word(ws.zone), z_state.min_word_time - now)
      return
    }

    clearTimeout(z_state.word_timeout)
    z_state.min_word_time = 0

    let word = z_state.letters.join(``)
    App.actions.check_word(ws, ws.zone, word)
    let msg = JSON.stringify({type: `WORD`, username: ws.username, word})
    z_state.letters = []

    App.zone_sockets(ws.zone).forEach((c) => {
      c.send(msg)
    })

    App.process_word(ws.zone, word, ws)
  }

  App.on_active_ws_different = (ws, data, z_state) => {
    let now = Date.now()

    if (now < z_state.lock_expires) {
      return false
    }

    z_state.is_pressed = false
    clearTimeout(z_state.letter_timeout)
    clearTimeout(z_state.word_timeout)
    z_state.min_word_time = 0

    if (z_state.current_sequence) {
      App.resolve_letter(ws.zone)
    }

    if (z_state.letters.length) {
      clearTimeout(z_state.word_timeout)
      App.resolve_word(ws.zone)
    }

    return true
  }

  App.on_active_ws_same = (ws, data, z_state) => {
    let now = Date.now()

    if (now > z_state.lock_expires) {
      z_state.takeover_time = now
    }

    if (!z_state.current_sequence && !z_state.is_pressed && (data.type === `DOWN`)) {
      z_state.control_start_time = now
    }

    let user_count = App.zone_sockets(ws.zone).length
    let spam_limit = user_count <= 1 ? App.spam_limit * 3 : App.spam_limit

    if ((now - z_state.control_start_time) > (spam_limit * 1000)) {
      App.blocked_ips[ws.ip] = now + App.block_seconds * 1000
      App.force_release(ws, ws.zone)
      ws.close(1008, `Spam detected`)
      return true
    }

    let spam_limit_2 = user_count <= 1 ? App.transmission_limit * 3 : App.transmission_limit

    if ((now - z_state.takeover_time) > (spam_limit_2 * 1000)) {
      App.blocked_ips[ws.ip] = now + App.soft_block_seconds * 1000
      App.force_release(ws, ws.zone)
      ws.close(1008, `Spam detected`)
      return true
    }

    return false
  }

  App.resolve_letter = (zone) => {
    let z_state = App.zone_states[zone]

    if (!z_state || !z_state.current_sequence) {
      return
    }

    z_state.min_letter_time = 0
    App.actions.check_code(z_state.last_active_ws, zone, z_state.current_sequence)
    let letter = App.shared.get_letter(z_state.current_script, z_state.current_sequence)

    if ((letter !== ``) && (z_state.letters.length < App.max_word_length)) {
      z_state.letters.push(letter)
    }

    let username = z_state.last_active_ws ? z_state.last_active_ws.username : ``
    let msg_letter = JSON.stringify({type: `LETTER`, username, letter})

    App.zone_sockets(zone).forEach((c) => {
      c.send(msg_letter)
    })

    let now = Date.now()
    z_state.current_sequence = ``
    z_state.control_start_time = now
    let unit = z_state.last_active_ws ? z_state.last_active_ws.unit_duration || z_state.settings.unit_duration : z_state.settings.unit_duration
    let min_word_gap = Math.floor(z_state.settings.unit_duration * 0.8 * z_state.settings.word_mult * 0.5)
    z_state.min_word_time = now + min_word_gap
    let word_delay = (unit * z_state.settings.word_mult) + 250 + 1500
    z_state.word_timeout = setTimeout(() => App.resolve_word(zone), word_delay)
  }

  App.resolve_word = (zone) => {
    let z_state = App.zone_states[zone]

    if (!z_state || !z_state.letters.length) {
      return
    }

    z_state.min_word_time = 0

    let word = z_state.letters.join(``)
    App.actions.check_word(z_state.last_active_ws, zone, word)
    let msg = JSON.stringify({type: `WORD`, username: z_state.last_active_ws ? z_state.last_active_ws.username : ``, word})
    z_state.letters = []

    App.zone_sockets(zone).forEach((c) => {
      c.send(msg)
    })

    App.process_word(zone, word, z_state.last_active_ws)
  }

  App.process_word = (zone, word, ws) => {
    let sekrit = Object.values(App.sekrits).find(s => s.word === word)

    if (sekrit) {
      if (ws && (ws.readyState === App.WebSocket.OPEN) && (ws.zone !== sekrit.zone)) {
        if (!sekrit.expires) {
          if (!App.user_sekrits[ws.username]) {
            App.user_sekrits[ws.username] = new Set()
          }

          App.user_sekrits[ws.username].add(sekrit.zone)
          App.zone_data_changed = true
        }

        App.go_to_zone(ws, sekrit.zone)
      }

      return
    }

    App.check_messages(ws, word)
    let is_jammer_word = App.is_jammer_word(word)

    if (word.length >= App.min_word_length) {
      if (App.word_match(word)) {
        if (!App.zone_data[zone]) {
          App.zone_data[zone] = {words: []}
        }

        if (is_jammer_word) {
          App.attack_jammer(zone, word, ws)
        }
        else {
          App.zone_data[zone].words = App.zone_data[zone].words.filter(w => w !== word)
          App.zone_data[zone].words.push(word)

          if (App.zone_data[zone].words.length > App.max_words) {
            App.zone_data[zone].words.shift()
          }

          App.check_zone_echo(zone)
          App.broadcast_zone_words(zone)
          App.check_anomaly(word)
          App.check_jammer(zone)
        }

        App.zone_data_changed = true
        App.update_zone_activity(zone, true)
      }

      if (!is_jammer_word) {
        App.heal_jammer(zone)
      }
    }
  }

  App.check_messages = (ws, word) => {
    if (!ws || (ws.readyState !== App.WebSocket.OPEN)) {
      return
    }

    for (let msg of App.messages) {
      if (msg.words.includes(word)) {
        App.send_message(ws, msg.text, msg.pissed)
        break
      }
    }
  }
}