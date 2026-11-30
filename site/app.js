/* Pointsman landing page: the signal-box toy in the hero.
   Vanilla JS, no build step. Motion runs on requestAnimationFrame and only while the box is on screen.
   Reduced motion: nothing slides; states still change so the toy stays complete. */
;(() => {
  'use strict'

  const { SVG_NS, isReduced, lerp, ease, clamp, clockTime, svg, el, pointAlong, createStage } = window.PointsmanSite

  /* ================================================================
     HERO: the signal box
     ================================================================ */

  const LINES = [
    {
      id: 'api',
      team: 'Team api',
      sub: 'lieutenant + 2 soldiers',
      battalion: true,
      members: ['lieutenant', 'soldier-1', 'soldier-2']
    },
    {
      id: 'web',
      team: 'Team web',
      sub: 'lieutenant + 1 soldier',
      battalion: true,
      members: ['lieutenant', 'soldier-1']
    },
    { id: 'docs', team: 'Solo agent', short: 'solo', members: ['docs-writer'] },
    { id: 'infra', team: 'Solo agent', short: 'solo', members: ['ci-fixer'] }
  ]
  const START_T = {
    'api/lieutenant': 0.66,
    'api/soldier-1': 0.3,
    'api/soldier-2': 0.1,
    'web/lieutenant': 0.48,
    'web/soldier-1': 0.76,
    'docs/docs-writer': 0.36,
    'infra/ci-fixer': 0.2
  }
  const LINE_SPEED = { api: 0.0125, web: 0.011, docs: 0.009, infra: 0.0135 }
  const JUNCTION = { line: 'api', a: 1, b: 2, t: 0.6, span: 0.045, file: 'src/auth/session.ts' }
  const WRAP_MIN = -0.08
  const WRAP_MAX = 1.08
  const ORDER_TRAVEL = 1.3
  const MESSAGE_TRAVEL = 1.6

  const LAYOUTS = {
    wide: {
      W: 900,
      H: 352,
      vertical: false,
      start: 205,
      end: 900,
      first: 64,
      inBundle: 34,
      gap: 52,
      box: [92, 22]
    },
    tall: {
      W: 360,
      H: 740,
      vertical: true,
      start: 150,
      end: 740,
      first: 50,
      inBundle: 36,
      gap: 50,
      box: [92, 22]
    }
  }

  const STUCK = [
    {
      unit: 'web/soldier-1',
      reason: 'the same test failed 3 times',
      order: 'Run only the failing test and paste the full error.'
    },
    {
      unit: 'infra/ci-fixer',
      reason: '3 failed shell commands in a row',
      order: 'Check the working folder, then run the build once.'
    },
    {
      unit: 'docs/docs-writer',
      reason: 'the link check failed 3 times',
      order: 'Skip external links and finish the page.'
    },
    {
      unit: 'api/lieutenant',
      reason: 'edited routes.ts 5 times in 20 steps',
      order: 'Stop editing routes.ts. Explain the bug in two lines first.'
    }
  ]
  const MESSAGES = [
    {
      from: 'api/soldier-2',
      to: 'api/lieutenant',
      text: 'Migration written. Running the tests next.'
    },
    {
      from: 'web/soldier-1',
      to: 'web/lieutenant',
      text: 'Form is done. Which endpoint do I call?'
    },
    { from: 'api/lieutenant', to: 'api/soldier-1', text: 'Leave session.ts to soldier-2 for now.' },
    {
      from: 'web/lieutenant',
      to: 'web/soldier-1',
      text: 'Use /auth/login. The shape is in the notes.'
    },
    { from: 'api/soldier-1', to: 'api/lieutenant', text: 'Tests pass on the cookie flow.' }
  ]

  function initHero() {
    const box = document.getElementById('box')
    const diagram = document.getElementById('diagram')
    if (!box || !diagram) return

    const registerList = document.getElementById('register')
    const bubble = document.getElementById('bubble')
    const figure = document.querySelector('.pm-figure')
    const lens = document.getElementById('pm-lens')
    const lamp = document.getElementById('lamp-send')
    const leverSend = document.getElementById('lever-send')
    const leverPoints = document.getElementById('lever-points')
    const slipFrom = document.getElementById('slip-from')
    const slipTarget = document.getElementById('slip-target')
    const orderInput = document.getElementById('order')
    const tallQuery = matchMedia('(max-width: 699px)')

    const units = LINES.flatMap((line, li) =>
      line.members.map((name, ti) => ({
        id: `${line.id}/${name}`,
        line: line.id,
        lineIndex: li,
        track: ti,
        name,
        t: START_T[`${line.id}/${name}`],
        state: 'run',
        tween: null,
        pinned: 0,
        node: null
      }))
    )
    const unitById = Object.fromEntries(units.map((u) => [u.id, u]))
    const label = (u) => `${u.name} on ${u.line}`

    const state = {
      layout: LAYOUTS.wide,
      trackPos: {}, // `${line}/${track}` -> y (wide) or x (tall)
      tokens: [],
      stuck: null, // { unit, reason, order, entry, since }
      clash: false,
      reversed: false,
      target: unitById['docs/docs-writer'],
      orderBusy: false,
      saidMessages: false,
      cycleIndex: 0,
      junctionNode: null,
      lampNode: null
    }

    /* ---------- geometry ---------- */
    function computeTracks(layout) {
      const pos = {}
      let cursor = layout.first
      LINES.forEach((line, li) => {
        if (li > 0) cursor += layout.gap
        line.members.forEach((_, ti) => {
          if (ti > 0) cursor += layout.inBundle
          pos[`${line.id}/${ti}`] = cursor
        })
      })
      return pos
    }
    function trackCoord(lineId, track) {
      return state.trackPos[`${lineId}/${track}`]
    }
    function pos(lineId, track, t) {
      const L = state.layout
      const along = lerp(L.start, L.end, t)
      const across = trackCoord(lineId, track)
      return L.vertical ? [across, along] : [along, across]
    }
    const unitPos = (u) => pos(u.line, u.track, u.t)

    /* ---------- build the diagram ---------- */
    function build() {
      const L = state.layout
      diagram.textContent = ''
      diagram.setAttribute('viewBox', `0 0 ${L.W} ${L.H}`)
      state.trackPos = computeTracks(L)

      const defs = svg('defs', {}, diagram)
      const clip = svg('clipPath', { id: 'track-area' }, defs)
      if (L.vertical)
        svg('rect', { x: 0, y: L.start - 14, width: L.W, height: L.H - L.start + 14 }, clip)
      else svg('rect', { x: L.start - 14, y: 0, width: L.W - L.start + 14, height: L.H }, clip)

      drawPlates(L)
      drawTracks(L)
      drawJunction(L)

      const layer = svg('g', { 'clip-path': 'url(#track-area)' }, diagram)
      units.forEach((u) => {
        u.node = drawUnit(layer, u, L)
      })
      state.tokenLayer = svg('g', {}, diagram)
      state.tokens.forEach((tok) => {
        tok.node = drawToken(tok.stamp)
      })
      units.forEach(paintUnit)
      paintJunction()
      render()
    }

    function drawPlates(L) {
      const g = svg('g', {}, diagram)
      const apiFirst = trackCoord('api', 0)
      const webLast = trackCoord('web', 1)
      if (L.vertical) {
        svg('path', { class: 'd-bracket', d: `M${apiFirst - 8} 40 V32 H${webLast + 8} V40` }, g)
        svg(
          'text',
          { class: 'd-bracket-text', x: (apiFirst + webLast) / 2, y: 24, 'text-anchor': 'middle' },
          g,
          'Battalion Launch'
        )
      } else {
        svg('path', { class: 'd-bracket', d: `M24 ${apiFirst - 12} H16 V${webLast + 12} H24` }, g)
        svg(
          'text',
          {
            class: 'd-bracket-text',
            transform: `translate(10 ${(apiFirst + webLast) / 2}) rotate(-90)`,
            'text-anchor': 'middle'
          },
          g,
          'Battalion Launch'
        )
      }
      LINES.forEach((line) => {
        const first = trackCoord(line.id, 0)
        const last = trackCoord(line.id, line.members.length - 1)
        const mid = (first + last) / 2
        if (L.vertical) {
          svg(
            'text',
            {
              class: 'd-plate-name',
              x: mid,
              y: 84,
              'text-anchor': 'middle',
              style: 'font-size:19px'
            },
            g,
            line.id
          )
          svg(
            'text',
            {
              class: 'd-plate-sub',
              x: mid,
              y: 102,
              'text-anchor': 'middle',
              style: 'font-size:11px'
            },
            g,
            line.short || line.team
          )
          line.members.forEach((_, ti) =>
            svg(
              'line',
              {
                class: 'd-tick',
                x1: trackCoord(line.id, ti),
                x2: trackCoord(line.id, ti),
                y1: 118,
                y2: 128
              },
              g
            )
          )
        } else {
          const top = line.members.length > 1 ? mid - 6 : mid - 4
          svg('text', { class: 'd-plate-name', x: 40, y: top }, g, line.id)
          svg('text', { class: 'd-plate-sub', x: 40, y: top + 18 }, g, line.team)
          if (line.sub) svg('text', { class: 'd-plate-sub', x: 40, y: top + 33 }, g, line.sub)
        }
      })
    }

    function drawTracks(L) {
      const g = svg('g', {}, diagram)
      units.forEach((u) => {
        const [x1, y1] = pos(u.line, u.track, (L.start - 10 - L.start) / (L.end - L.start))
        const [x2, y2] = pos(u.line, u.track, 1)
        svg('line', { class: 'd-track', x1, y1, x2, y2 }, g)
        const [sx, sy] = pos(u.line, u.track, -10 / (L.end - L.start))
        if (L.vertical)
          svg(
            'line',
            {
              class: 'd-tick',
              x1: sx - 8,
              x2: sx + 8,
              y1: sy,
              y2: sy,
              style: 'opacity:.9;stroke-width:3'
            },
            g
          )
        else
          svg(
            'line',
            {
              class: 'd-tick',
              x1: sx,
              x2: sx,
              y1: sy - 8,
              y2: sy + 8,
              style: 'opacity:.9;stroke-width:3'
            },
            g
          )
      })
    }

    function drawJunction(L) {
      const J = JUNCTION
      const g = svg('g', { class: 'd-junction' }, diagram)
      const a0 = pos(J.line, J.a, J.t - J.span)
      const b1 = pos(J.line, J.b, J.t + J.span)
      const b0 = pos(J.line, J.b, J.t - J.span)
      const a1 = pos(J.line, J.a, J.t + J.span)
      svg(
        'path',
        {
          class: 'd-cross',
          d: `M${a0[0]} ${a0[1]} L${b1[0]} ${b1[1]} M${b0[0]} ${b0[1]} L${a1[0]} ${a1[1]}`
        },
        g
      )
      const blade = pos(J.line, J.a, J.t - J.span - 0.02)
      const bladeLen = 18
      if (L.vertical)
        svg(
          'line',
          { class: 'd-blade', x1: blade[0], y1: blade[1], x2: blade[0], y2: blade[1] + bladeLen },
          g
        )
      else
        svg(
          'line',
          { class: 'd-blade', x1: blade[0], y1: blade[1], x2: blade[0] + bladeLen, y2: blade[1] },
          g
        )

      const lampAt = pos(J.line, J.b, J.t - J.span - 0.05)
      const off = 16
      const [lx, ly] = L.vertical ? [lampAt[0] + off, lampAt[1]] : [lampAt[0], lampAt[1] + off]
      svg('line', { class: 'd-lamp-post', x1: lampAt[0], y1: lampAt[1], x2: lx, y2: ly }, g)
      state.lampNode = svg('circle', { class: 'd-lamp', cx: lx, cy: ly, r: 5.5 }, g)

      const mid = pos(J.line, J.b, J.t)
      const textW = J.file.length * 6.8 + 12
      if (L.vertical) {
        const tx = mid[0] + 22
        const fg = svg('g', { transform: `translate(${tx} ${mid[1] + 30}) rotate(-90)` }, g)
        svg(
          'rect',
          { class: 'd-file-bg', x: -textW / 2, y: -9, width: textW, height: 17, rx: 3 },
          fg
        )
        svg('text', { class: 'd-file', x: 0, y: 3.5, 'text-anchor': 'middle' }, fg, J.file)
      } else {
        const fg = svg('g', { transform: `translate(${mid[0]} ${mid[1] + 32})` }, g)
        svg(
          'rect',
          { class: 'd-file-bg', x: -textW / 2, y: -9, width: textW, height: 17, rx: 3 },
          fg
        )
        svg('text', { class: 'd-file', x: 0, y: 3.5, 'text-anchor': 'middle' }, fg, J.file)
      }
      state.junctionNode = g
    }

    function drawUnit(layer, u, L) {
      const [w, h] = L.box
      const g = svg('g', { class: 'unit', tabindex: 0, role: 'button' }, layer)
      svg(
        'rect',
        { class: 'unit-halo', x: -w / 2 - 4, y: -h / 2 - 4, width: w + 8, height: h + 8, rx: 6 },
        g
      )
      svg('rect', { class: 'unit-box', x: -w / 2, y: -h / 2, width: w, height: h, rx: 3.5 }, g)
      svg(
        'rect',
        { class: 'unit-ring', x: -w / 2 - 4, y: -h / 2 - 4, width: w + 8, height: h + 8, rx: 6 },
        g
      )
      svg('text', { class: 'unit-text', x: 0, y: 4, 'text-anchor': 'middle' }, g, u.name)
      g.addEventListener('click', () => selectTarget(u, true))
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          selectTarget(u, true)
        }
      })
      return g
    }

    function drawToken(stampText) {
      const g = svg('g', { class: 'token' }, state.tokenLayer)
      const w = stampText.length * 6.5 + 14
      const stamp = svg('g', { class: 'token-stamp' }, g)
      svg('rect', { x: -w / 2, y: -34, width: w, height: 18, rx: 3 }, stamp)
      svg('text', { x: 0, y: -21.5, 'text-anchor': 'middle' }, stamp, stampText)
      svg('circle', { class: 'token-dot', r: 6.5 }, g)
      return { g, stamp, w }
    }

    /* ---------- painting ---------- */
    function paintUnit(u) {
      if (!u.node) return
      const stateWord =
        { run: 'working', stuck: 'stuck, needs you', held: 'held at a signal' }[u.state] ||
        'working'
      u.node.classList.toggle('is-stuck', u.state === 'stuck')
      u.node.classList.toggle('is-held', u.state === 'held')
      u.node.classList.toggle('is-selected', state.target === u)
      u.node.setAttribute(
        'aria-label',
        `${u.line} line, ${u.name}, ${stateWord}. Make it the order target.`
      )
    }
    function paintJunction() {
      if (!state.junctionNode) return
      state.junctionNode.classList.toggle('is-reversed', state.reversed)
      state.junctionNode.classList.toggle('is-clash', state.clash === 'set')
      state.lampNode.classList.toggle('is-red', state.clash === 'set')
    }
    function paintLamp() {
      const lit = Boolean(state.stuck)
      lamp.classList.toggle('is-lit', lit)
      lens.classList.toggle('is-lit', lit)
    }

    function render() {
      const L = state.layout
      units.forEach((u) => {
        const [x, y] = unitPos(u)
        u.node.setAttribute(
          'transform',
          L.vertical ? `translate(${x} ${y}) rotate(-90)` : `translate(${x} ${y})`
        )
      })
      state.tokens.forEach((tok) => {
        const [x, y] = pointAlong(tok.points(), ease(tok.k))
        tok.node.g.setAttribute('transform', `translate(${x} ${y})`)
        const half = tok.node.w / 2
        const shift = clamp(x, half + 2, L.W - half - 2) - x
        tok.node.stamp.setAttribute('transform', `translate(${shift} 0)`)
      })
    }

    /* ---------- the loop ---------- */
    function step(dt, now) {
      const reduced = isReduced()
      units.forEach((u) => {
        if (u.tween) {
          const k = reduced ? 1 : clamp((now - u.tween.t0) / u.tween.dur, 0, 1)
          u.t = lerp(u.tween.from, u.tween.to, ease(k))
          if (k >= 1) {
            const done = u.tween.done
            u.tween = null
            if (done) done()
          }
          return
        }
        if (u.state !== 'run' || reduced) return
        u.t += LINE_SPEED[u.line] * dt
        if (u.t > WRAP_MAX && !u.pinned) u.t = WRAP_MIN
      })
      state.tokens = state.tokens.filter((tok) => {
        tok.k = reduced ? 1 : clamp(tok.k + dt / tok.dur, 0, 1)
        if (tok.k < 1) return true
        tok.node.g.remove()
        tok.done()
        return false
      })
      render()
    }

    const stage = createStage(box, step)

    function tweenUnit(u, to, dur, done) {
      u.tween = { from: u.t, to, t0: stage.now(), dur, done }
    }

    function sendToken(stampText, points, dur, done) {
      const tok = { stamp: stampText, points, dur, k: 0, done, node: null }
      tok.node = drawToken(stampText)
      state.tokens.push(tok)
      render()
    }

    /* ---------- voice and register ---------- */
    function say(text) {
      bubble.textContent = text
      bubble.classList.remove('is-new')
      figure.classList.remove('is-talking')
      void bubble.offsetWidth
      bubble.classList.add('is-new')
      figure.classList.add('is-talking')
    }

    function write({ text, stamp, needs }) {
      const li = el('li', `reg${needs ? ' is-needs' : ''}`)
      const time = el('time', '', clockTime())
      const body = el('span')
      if (stamp) body.appendChild(el('span', 'stamp', stamp))
      body.appendChild(document.createTextNode(text))
      li.append(time, body)
      registerList.appendChild(li)
      while (registerList.children.length > 7) registerList.firstElementChild.remove()
      return li
    }
    function settle(entry, note) {
      if (!entry) return
      entry.classList.remove('is-needs')
      entry.querySelector('span').appendChild(el('span', 'reg-done', note))
    }

    /* ---------- the order slip ---------- */
    function selectTarget(u, byHand) {
      state.target = u
      slipTarget.textContent = label(u)
      const fromCommander = state.stuck && state.stuck.unit === u
      slipFrom.textContent = fromCommander ? 'From the commander, for your OK' : 'Your order'
      slipFrom.classList.toggle('is-commander', Boolean(fromCommander))
      orderInput.value = fromCommander ? state.stuck.order : 'Run the tests and tell me what fails.'
      units.forEach(paintUnit)
      if (byHand) {
        say(
          fromCommander
            ? `that's the stuck one. the commander wrote an order. pull lever 1 to send it.`
            : `${u.name} on the ${u.line} line it is. write an order and pull lever 1.`
        )
      }
    }

    /* ---------- events ---------- */
    function makeStuck(spec) {
      const u = unitById[spec.unit]
      if (state.stuck || u.state !== 'run' || u.pinned || (state.clash && u.line === JUNCTION.line))
        return false
      u.state = 'stuck'
      const entry = write({ text: `${label(u)} is stuck: ${spec.reason}.`, needs: true })
      state.stuck = { unit: u, reason: spec.reason, order: spec.order, entry, since: stage.now() }
      selectTarget(u, false)
      paintUnit(u)
      paintLamp()
      say(
        `psst. ${u.name} on the ${u.line} line is stuck. pull lever 1 to send it the commander's order.`
      )
      return true
    }

    function sendMessage(spec) {
      const from = unitById[spec.from]
      const to = unitById[spec.to]
      if ([from, to].some((u) => u.state !== 'run' || u.tween)) return false
      from.pinned += 1
      to.pinned += 1
      const start = unitPos(from)
      const hop = pos(to.line, to.track, from.t)
      const stamp = `${from.name} → ${to.name}`
      sendToken(
        stamp,
        () => [start, hop, unitPos(to)],
        MESSAGE_TRAVEL,
        () => {
          from.pinned -= 1
          to.pinned -= 1
          flash(to)
          write({ stamp: `[${from.name} → ${to.name} via Pointsman]`, text: ` ${spec.text}` })
        }
      )
      if (!state.saidMessages && !state.stuck) {
        state.saidMessages = true
        say('they talk to each other through me. every message gets a stamp with who sent it.')
      }
      return true
    }

    function flash(u) {
      u.node.classList.add('is-got')
      setTimeout(() => u.node.classList.remove('is-got'), 700)
    }

    function startClash() {
      const J = JUNCTION
      const a = unitById[`${J.line}/${LINES[0].members[J.a]}`]
      const b = unitById[`${J.line}/${LINES[0].members[J.b]}`]
      if (state.clash || [a, b].some((u) => u.state !== 'run' || u.pinned || u.tween)) return false
      state.clash = 'approach'
      a.pinned += 1
      b.pinned += 1
      tweenUnit(a, J.t - J.span - 0.07, 1.6)
      tweenUnit(b, J.t - J.span - 0.14, 1.6, () => {
        state.clash = 'set'
        const wasReversed = state.reversed
        state.reversed = false
        leverPoints.setAttribute('aria-pressed', 'false')
        b.state = 'held'
        paintUnit(b)
        paintJunction()
        const entry = write({
          text: `${a.name} and ${b.name} on ${J.line} are both editing ${J.file}.`,
          needs: true
        })
        say(
          `two of them want ${J.file}. ${wasReversed ? 'points back to normal, ' : ''}${b.name} waits at the signal.`
        )
        tweenUnit(a, J.t + J.span + 0.08, 2.4, () => {
          a.pinned -= 1
        })
        stage.after(3.4, () => {
          b.state = 'run'
          b.pinned -= 1
          state.clash = false
          paintUnit(b)
          paintJunction()
          settle(entry, 'Cleared: soldier-1 finished with the file.')
          if (state.stuck) say(`clear. ${state.stuck.unit.name} is still stuck though. lever 1.`)
        })
      })
      return true
    }

    /* ---------- levers ---------- */
    function pull(lever) {
      lever.classList.remove('is-pulled')
      void lever.offsetWidth
      lever.classList.add('is-pulled')
      setTimeout(() => lever.classList.remove('is-pulled'), 650)
    }

    function sendOrder() {
      pull(leverSend)
      if (state.orderBusy) return
      const u = state.target
      const text = orderInput.value.trim().replace(/\s+/g, ' ').slice(0, 120) || 'Continue.'
      state.orderBusy = true
      u.pinned += 1
      const start = pos(u.line, u.track, -10 / (state.layout.end - state.layout.start))
      sendToken(
        'from you via Pointsman',
        () => [start, unitPos(u)],
        ORDER_TRAVEL,
        () => deliver(u, text)
      )
    }

    function deliver(u, text) {
      const stamp = '[from you via Pointsman]'
      const finish = () => {
        u.pinned -= 1
        state.orderBusy = false
        flash(u)
        write({ stamp, text: ` to ${label(u)}: ${text}` })
      }
      if (u.state === 'stuck') {
        u.state = 'run'
        settle(state.stuck.entry, 'Order sent. Moving again.')
        state.stuck = null
        paintUnit(u)
        paintLamp()
        finish()
        selectTarget(u, false)
        say(`delivered. it knows the order came from you, because I stamp every one.`)
        return
      }
      if (u.state === 'held' || u.tween) {
        finish()
        say('delivered to the waiting one. it reads it when the signal clears.')
        return
      }
      write({ text: `${label(u)} is working. Your order waits until it's back at its prompt.` })
      say(`${u.name} is busy, so I hold your order until it's at its prompt. never mid-step.`)
      stage.after(isReduced() ? 0.5 : 2.2, () => {
        finish()
        say('there. delivered at its prompt, stamped from you.')
      })
    }

    function throwPoints() {
      if (state.clash) {
        pull(leverPoints)
        say("it's interlocked. points won't move while someone's on them.")
        return
      }
      state.reversed = !state.reversed
      leverPoints.setAttribute('aria-pressed', String(state.reversed))
      paintJunction()
      say(
        state.reversed
          ? 'clack. points reversed. nobody on them, no harm done.'
          : 'points back to normal. every agent on its own track.'
      )
    }

    box.addEventListener('submit', (e) => {
      e.preventDefault()
      sendOrder()
    })
    leverPoints.addEventListener('click', throwPoints)
    box.querySelectorAll('.chip').forEach((chip) =>
      chip.addEventListener('click', () => {
        orderInput.value = chip.dataset.order
        orderInput.focus()
      })
    )

    /* type anywhere: while the box is on screen, letters go into the order slip */
    document.addEventListener('keydown', (e) => {
      if (
        !stage.isOnScreen() ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.key.length !== 1 ||
        e.key === ' '
      )
        return
      const active = document.activeElement
      if (
        active &&
        active.closest('input, textarea, select, [contenteditable], details, a, button, .unit')
      )
        return
      e.preventDefault()
      orderInput.value = e.key
      orderInput.focus()
      say('writing an order. press Enter to pull lever 1.')
    })

    /* ---------- the script: a few guaranteed beats, then a gentle cycle ---------- */
    function cycle() {
      state.cycleIndex += 1
      const n = state.cycleIndex
      if (state.stuck && stage.now() - state.stuck.since > 14 && n % 3 === 0) {
        say(`${state.stuck.unit.name} is still stuck. lever 1, or press Enter in the order slip.`)
      }
      const roll = n % 5
      const done =
        (roll === 1 && startClash()) ||
        (roll === 3 && makeStuck(STUCK[(Math.floor(n / 5) + 1) % STUCK.length])) ||
        sendMessage(MESSAGES[n % MESSAGES.length])
      if (!done) sendMessage(MESSAGES[(n + 2) % MESSAGES.length])
      stage.after(4.2 + (n % 3) * 0.9, cycle)
    }

    write({ text: ' docs-writer started on docs. Solo agent.' })
    write({ text: ' Team web started. lieutenant called in soldier-1.' })
    write({ text: ' Team api started. lieutenant called in soldier-1 and soldier-2.' })
    write({ stamp: '[lieutenant → soldier-1 via Pointsman]', text: ' Write the cookie migration.' })

    stage.after(1.4, () => sendMessage(MESSAGES[0]))
    stage.after(3.4, () => makeStuck(STUCK[0]))
    stage.after(9.5, () => startClash() || sendMessage(MESSAGES[1]))
    stage.after(14, cycle)

    function applyLayout() {
      state.layout = tallQuery.matches ? LAYOUTS.tall : LAYOUTS.wide
      build()
    }
    tallQuery.addEventListener('change', applyLayout)
    applyLayout()
    selectTarget(state.target, false)
  }


  initHero()
})()
