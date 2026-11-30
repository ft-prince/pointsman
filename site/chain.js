/* Pointsman landing page: the chain-of-command diagram. A token travels the rails between agents,
   stopping for your Send in Ask mode, held by the loop guard, queued for a busy agent. */
;(() => {
  'use strict'

  const { SVG_NS, isReduced, lerp, ease, clamp, clockTime, svg, el, pointAlong, createStage } = window.PointsmanSite

  /* ================================================================
     CHAIN OF COMMAND
     ================================================================ */

  const CHAIN = [
    { from: 'api-s1', to: 'api-lt', text: 'Migration written. Running the tests next.' },
    {
      from: 'api-lt',
      to: 'api-s2',
      text: 'Write tests for the cookie flow. Leave session.ts alone.'
    },
    { from: 'web-lt', to: 'api-lt', text: 'Is /auth/login ready? I need the response shape.' },
    { from: 'web-lt', to: 'web-s1', text: 'Hook the form up to /auth/login.', busy: true },
    { from: 'api-s2', to: 'api-lt', text: 'Done. Done. Done.', loop: true },
    { from: 'commander', to: 'api-lt', text: 'Wait for Team web before you merge.', proposal: true }
  ]
  const CHAIN_SPEED = 260 // px per second
  const NOTE = {
    auto: 'Auto: messages go straight through, stamped and guarded.',
    ask: 'Ask: every message waits for your Send.'
  }

  function initChain() {
    const wrap = document.getElementById('tree-wrap')
    const wire = document.getElementById('wire')
    const token = document.getElementById('chain-token')
    const note = document.getElementById('mode-note')
    if (!wrap || !wire || !token) return

    const nodes = Object.fromEntries(
      [...wrap.querySelectorAll('li[data-node]')].map((li) => [li.dataset.node, li])
    )
    const switches = [...document.querySelectorAll('.switch-btn')]
    const flow = { mode: 'auto', index: 0, active: null, waiting: false }

    const parentOf = (li) => li.parentElement.closest('li[data-node]')
    const ancestors = (li) => {
      const out = []
      let cur = li
      while (cur) {
        out.push(cur)
        cur = parentOf(cur)
      }
      return out
    }
    const box = (li) => {
      const r = li.querySelector(':scope > .node .desc').getBoundingClientRect()
      const w = wrap.getBoundingClientRect()
      return {
        left: r.left - w.left,
        right: r.right - w.left,
        top: r.top - w.top,
        bottom: r.bottom - w.top,
        cy: (r.top + r.bottom) / 2 - w.top
      }
    }
    const railX = (li) =>
      li.getBoundingClientRect().left - wrap.getBoundingClientRect().left - 20 + 1.5

    /* polyline from one node to another along the rails, through their common ancestor */
    function route(fromLi, toLi) {
      const up = ancestors(fromLi)
      const down = ancestors(toLi)
      const common = up.find((n) => down.includes(n))
      const pts = []
      const climb = (li) => {
        const b = box(li)
        const x = railX(li)
        return [
          [b.left, b.cy],
          [x, b.cy],
          [x, box(parentOf(li)).bottom]
        ]
      }
      if (fromLi === common) pts.push([box(fromLi).left + 14, box(fromLi).bottom])
      for (const li of up) {
        if (li === common) break
        pts.push(...climb(li))
      }
      const downPath = []
      down
        .slice(0, down.indexOf(common))
        .reverse()
        .forEach((li) => {
          const b = box(li)
          const x = railX(li)
          downPath.push([x, box(parentOf(li)).bottom], [x, b.cy], [b.left, b.cy])
        })
      return pts.concat(downPath)
    }

    function nodeLabel(li) {
      return li.dataset.team ? `${li.dataset.name}, ${li.dataset.team}` : li.dataset.name
    }

    function addEntry(evt) {
      const fromLi = nodes[evt.from]
      const toLi = nodes[evt.to]
      const li = el('li', 'wire-item')
      const stamp = evt.proposal
        ? '[Proposal from the commander]'
        : `[Message from ${fromLi.dataset.name} (${fromLi.dataset.role}) via Pointsman]`
      li.appendChild(el('span', 'stamp', stamp))
      const p = el('p', 'wire-text', `"${evt.text}" `)
      p.appendChild(el('span', 'wire-to', `to ${nodeLabel(toLi)}`))
      li.appendChild(p)
      const status = el('p', 'wire-state', 'On its way')
      li.appendChild(status)
      wire.appendChild(li)
      while (wire.children.length > 4) wire.firstElementChild.remove()
      return { li, status }
    }

    function animate(points, from, to, onDone) {
      const len = points
        .slice(1)
        .reduce((s, p, i) => s + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0)
      const dur = isReduced() ? 0 : Math.max(0.5, (len * Math.abs(to - from)) / CHAIN_SPEED)
      const t0 = performance.now()
      token.classList.add('is-on')
      const frame = (now) => {
        const k = dur === 0 ? 1 : clamp((now - t0) / (dur * 1000), 0, 1)
        const [x, y] = pointAlong(points, lerp(from, to, ease(k)))
        token.style.transform = `translate(${x}px, ${y}px)`
        if (k < 1) requestAnimationFrame(frame)
        else onDone()
      }
      requestAnimationFrame(frame)
    }

    function setTalking(li, cls, on) {
      if (li) li.classList.toggle(cls, on)
    }

    function next() {
      if (flow.active || !onScreen) return
      const evt = CHAIN[flow.index % CHAIN.length]
      flow.index += 1
      const fromLi = nodes[evt.from]
      const toLi = nodes[evt.to]
      const points = route(fromLi, toLi)
      const entry = addEntry(evt)
      flow.active = { evt, entry, points, fromLi, toLi }
      setTalking(fromLi, 'is-talking', true)
      const needsYou = evt.proposal || (flow.mode === 'ask' && !evt.loop)
      const firstLeg = needsYou || evt.loop ? 0.5 : evt.busy ? 0.86 : 1
      animate(points, 0, firstLeg, () => {
        if (evt.loop) return holdLoop()
        if (needsYou) return askUser()
        if (evt.busy) return queueBusy()
        arrive()
      })
    }

    function arrive() {
      const { entry, toLi, fromLi } = flow.active
      entry.status.textContent = 'Delivered, stamped.'
      setTalking(fromLi, 'is-talking', false)
      setTalking(toLi, 'is-got', true)
      token.classList.remove('is-on')
      setTimeout(() => setTalking(toLi, 'is-got', false), 700)
      finish()
    }

    function queueBusy() {
      const { entry, toLi, points } = flow.active
      entry.status.textContent = `Queued: ${toLi.dataset.name} is working. It gets this at its prompt.`
      setTimeout(() => animate(points, 0.86, 1, arrive), isReduced() ? 400 : 1800)
    }

    function holdLoop() {
      const { entry, fromLi } = flow.active
      entry.status.textContent = 'Held: the same message three times in a row. Loop stopped.'
      setTalking(fromLi, 'is-talking', false)
      token.classList.remove('is-on')
      finish()
    }

    function askUser() {
      const { entry, evt, fromLi, toLi, points } = flow.active
      flow.waiting = true
      token.classList.add('is-waiting')
      entry.li.classList.add('is-waiting')
      setTalking(toLi, 'is-waiting', true)
      entry.status.textContent = evt.proposal
        ? 'Waiting for your Send. The commander never sends on its own.'
        : 'Waiting for you.'
      const actions = el('div', 'wire-actions')
      const send = el('button', 'btn btn--signal', 'Send')
      const hold = el('button', 'btn btn--line', evt.proposal ? 'Dismiss' : 'Hold')
      send.type = 'button'
      hold.type = 'button'
      actions.append(send, hold)
      entry.li.appendChild(actions)
      const resolve = (approved) => {
        actions.remove()
        flow.waiting = false
        token.classList.remove('is-waiting')
        entry.li.classList.remove('is-waiting')
        setTalking(toLi, 'is-waiting', false)
        if (approved) {
          entry.status.textContent = 'Sent by you.'
          animate(points, 0.5, 1, arrive)
          return
        }
        entry.status.textContent = evt.proposal ? 'Dismissed.' : 'Held by you.'
        setTalking(fromLi, 'is-talking', false)
        token.classList.remove('is-on')
        finish()
      }
      send.addEventListener('click', () => resolve(true))
      hold.addEventListener('click', () => resolve(false))
    }

    function finish() {
      flow.active = null
      setTimeout(next, isReduced() ? 2600 : 2200)
    }

    switches.forEach((btn) =>
      btn.addEventListener('click', () => {
        flow.mode = btn.dataset.mode
        switches.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)))
        note.textContent = NOTE[flow.mode]
      })
    )

    let onScreen = false
    new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting
        if (onScreen && !flow.active) setTimeout(next, 600)
      },
      { threshold: 0.2 }
    ).observe(wrap)

    // a first message already on the wire, so the panel isn't empty before it scrolls in
    ;[
      { from: 'commander', to: 'battalion', text: 'Objective: ship sign-in for v1.', proposal: true, note: 'Sent by you.' },
      { from: 'api-lt', to: 'api-s1', text: 'Write the cookie migration.' },
    ].forEach((evt) => {
      const seed = addEntry(evt)
      seed.status.textContent = evt.note || 'Delivered, stamped.'
    })
  }

  initChain()
})()
