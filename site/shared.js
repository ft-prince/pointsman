/* Pointsman landing page: small helpers shared by the hero toy (app.js) and the chain diagram (chain.js). */
;(() => {
  'use strict'

  const SVG_NS = 'http://www.w3.org/2000/svg'
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)')
  const isReduced = () => motionQuery.matches

  const lerp = (a, b, k) => a + (b - a) * k
  const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2)
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
  const clockTime = () =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })

  function svg(tag, attrs, parent, text) {
    const el = document.createElementNS(SVG_NS, tag)
    Object.entries(attrs || {}).forEach(([k, v]) => el.setAttribute(k, String(v)))
    if (text != null) el.textContent = text
    if (parent) parent.appendChild(el)
    return el
  }

  function el(tag, className, text) {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text != null) node.textContent = text
    return node
  }

  /* point at fraction k (0..1) along a polyline */
  function pointAlong(points, k) {
    const lengths = points
      .slice(1)
      .map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]))
    const total = lengths.reduce((a, b) => a + b, 0)
    let d = clamp(k, 0, 1) * total
    for (let i = 0; i < lengths.length; i++) {
      if (d <= lengths[i] || i === lengths.length - 1) {
        const f = lengths[i] ? clamp(d / lengths[i], 0, 1) : 1
        return [lerp(points[i][0], points[i + 1][0], f), lerp(points[i][1], points[i + 1][1], f)]
      }
      d -= lengths[i]
    }
    return points[points.length - 1]
  }

  /* a rAF loop that runs only while `target` is on screen, plus a clock in simulated seconds */
  function createStage(target, step) {
    let onScreen = false
    let raf = 0
    let last = 0
    let now = 0
    let jobs = []
    const frame = (time) => {
      const dt = Math.min(0.05, (time - last) / 1000)
      last = time
      now += dt
      const due = jobs.filter((j) => j.at <= now)
      jobs = jobs.filter((j) => j.at > now)
      due.forEach((j) => j.fn())
      step(dt, now)
      raf = requestAnimationFrame(frame)
    }
    const start = () => {
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
    const stop = () => cancelAnimationFrame(raf)
    new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting === onScreen) return
        onScreen = entry.isIntersecting
        if (onScreen) start()
        else stop()
      },
      { threshold: 0.04 }
    ).observe(target)
    return {
      now: () => now,
      after: (sec, fn) => jobs.push({ at: now + sec, fn }),
      isOnScreen: () => onScreen
    }
  }


  window.PointsmanSite = { SVG_NS, isReduced, lerp, ease, clamp, clockTime, svg, el, pointAlong, createStage }
})()
