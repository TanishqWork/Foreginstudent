// Drives the draft field imperatively so the 60fps tilt, hops and reading pass never re-render React.
import { COLS, ROWS, HOME_TILE, evidenceCount, gapCount, tiles as tileData } from './data'

type Classes = Record<string, string>
type Point = { x: number; y: number }

const BASE_RZ = -42
const BASE_RX = 56
const HOP_MS = 620

const ease = (t: number) => (t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

export function startDraftField(root: HTMLElement, css: Classes, reduced: boolean): () => void {
  const pick = <T extends Element = HTMLElement>(name: string) => root.querySelector(`[data-df="${name}"]`) as T
  const wrap = pick('wrap')
  const plane = pick('plane')
  const student = pick('student')
  const hop = pick('hop')
  const callout = pick('callout')
  const status = pick('status')
  const statusText = pick('status-text')
  const tip = pick('tip')
  const tipLabel = pick('tip-label')
  const tipQuote = pick('tip-quote')
  const tipNote = pick('tip-note')

  const tiles = [...plane.querySelectorAll<HTMLElement>('[data-key]')]
  const byKey = new Map(tiles.map((tile) => [tile.dataset.key!, tile]))
  const dataByKey = new Map(tileData.map((tile) => [tile.key, tile]))
  const home = byKey.get(HOME_TILE)!
  const tourStops = tiles.filter((tile) => tile.dataset.kind === 'evidence' && tile !== home)

  let disposed = false
  let found = false
  let scale = 1
  let figureScale = 1
  const timers = new Set<number>()
  const wait = (ms: number) => new Promise<void>((resolve) => {
    const id = window.setTimeout(() => { timers.delete(id); resolve() }, ms)
    timers.add(id)
  })

  /* ---------- fit the grid to the space ---------- */
  const fit = () => {
    scale = Math.max(.44, Math.min(1.08, root.clientWidth / 980, root.clientHeight / 700))
    wrap.style.setProperty('--s', scale.toFixed(3))
    figureScale = Math.min(scale, .95)
    student.style.setProperty('--k', figureScale.toFixed(3))
  }
  const resize = new ResizeObserver(fit)
  resize.observe(root)
  fit()

  /* ---------- tilt with the pointer ---------- */
  let rz = BASE_RZ, rx = BASE_RX, targetRz = BASE_RZ, targetRx = BASE_RX
  let pointer: Point | null = null
  const onMove = (event: PointerEvent) => {
    const box = root.getBoundingClientRect()
    pointer = { x: event.clientX - box.left, y: event.clientY - box.top }
    if (!reduced) {
      targetRz = BASE_RZ + (pointer.x / box.width - .5) * 9
      targetRx = BASE_RX - (pointer.y / box.height - .5) * 6
    }
    if (tip.classList.contains(css.tipOn) && !pinnedUntil) placeTip(pointer)
  }
  const onLeave = () => { targetRz = BASE_RZ; targetRx = BASE_RX; pointer = null; if (!pinnedUntil) hideTip() }

  /* ---------- tooltip ---------- */
  let pinnedUntil = 0
  const placeTip = (at: Point) => {
    const x = Math.min(at.x + 18, root.clientWidth - 276)
    tip.style.left = `${Math.max(8, x)}px`
    tip.style.top = `${Math.min(at.y + 18, root.clientHeight - 150)}px`
  }
  const showTip = (tile: HTMLElement, at: Point) => {
    const data = dataByKey.get(tile.dataset.key!)!
    const kind = found ? data.kind : 'generic'
    const shown = found ? data : { ...data, text: tileData.find((t) => t.kind === 'generic')!.text }
    tip.dataset.kind = kind
    tipLabel.textContent = kind === 'evidence' ? 'Makes your case · keep' : kind === 'gap' ? 'The prompt asks · not answered yet' : 'Reads as generic'
    tipQuote.textContent = shown.text
    tipNote.textContent = kind === 'evidence' ? 'Specific action, a detail, a result.' : kind === 'gap' ? 'A reader will notice this is missing.' : 'True, but anyone could have written it.'
    placeTip(at)
    tip.classList.add(css.tipOn)
  }
  const hideTip = () => tip.classList.remove(css.tipOn)

  const tileFromEvent = (event: Event) => (event.target as Element).closest<HTMLElement>('[data-key]')
  const onOver = (event: PointerEvent) => {
    const tile = tileFromEvent(event)
    if (!tile || pinnedUntil || event.pointerType === 'touch') return
    const box = root.getBoundingClientRect()
    showTip(tile, { x: event.clientX - box.left, y: event.clientY - box.top })
  }
  const onOut = (event: PointerEvent) => {
    if (pinnedUntil) return
    const next = event.relatedTarget as Element | null
    if (!next?.closest?.('[data-key]')) hideTip()
  }

  /* ---------- the student: stands on a tile, hops between them ---------- */
  let standing: HTMLElement | null = null
  let position: Point = { x: 0, y: 0 }
  let hopping: { from: Point; started: number } | null = null
  let landedAt = -1e9
  let facing = 1

  const anchorOf = (tile: HTMLElement): Point => {
    const box = root.getBoundingClientRect()
    const face = tile.querySelector(`.${css.face}`)!.getBoundingClientRect()
    return { x: face.left + face.width / 2 - box.left, y: face.top + face.height / 2 - box.top }
  }
  const say = (text: string) => {
    callout.classList.add(css.calloutSwap)
    const id = window.setTimeout(() => { callout.textContent = text; callout.classList.remove(css.calloutSwap); timers.delete(id) }, 180)
    timers.add(id)
  }
  const goTo = (tile: HTMLElement, line?: string) => {
    if (tile === standing && !line) return
    standing?.classList.remove(css.standing)
    const from = standing ? position : null
    standing = tile
    tile.classList.add(css.standing)
    if (from && !reduced) hopping = { from, started: performance.now() }
    else position = anchorOf(tile)
    say(line ?? dataByKey.get(tile.dataset.key!)!.note)
  }

  let lastInteraction = -1e9
  const onClick = (event: MouseEvent) => {
    const tile = tileFromEvent(event)
    if (!tile || !found) return
    lastInteraction = performance.now()
    const box = root.getBoundingClientRect()
    showTip(tile, { x: event.clientX - box.left, y: event.clientY - box.top })
    pinnedUntil = performance.now() + 2600
    goTo(tile)
  }

  /* ---------- frame loop ---------- */
  let raf = 0
  const frame = (now: number) => {
    if (disposed) return
    rz += (targetRz - rz) * .06
    rx += (targetRx - rx) * .06
    plane.style.setProperty('--rz', `${rz.toFixed(2)}deg`)
    plane.style.setProperty('--rx', `${rx.toFixed(2)}deg`)

    if (pinnedUntil && now > pinnedUntil) { pinnedUntil = 0; hideTip() }

    if (standing) {
      let lift = 0
      const target = anchorOf(standing)
      if (hopping) {
        const progress = Math.min(1, (now - hopping.started) / HOP_MS)
        const t = ease(progress)
        if (Math.abs(target.x - hopping.from.x) > 2) facing = target.x < hopping.from.x ? -1 : 1
        position = { x: hopping.from.x + (target.x - hopping.from.x) * t, y: hopping.from.y + (target.y - hopping.from.y) * t }
        lift = Math.sin(Math.PI * progress) * 70 * figureScale
        if (progress >= 1) { hopping = null; landedAt = now }
      } else {
        position = target
      }
      // squash on take-off and landing, stretch in the air
      const sinceLanding = now - landedAt
      let sy = 1
      if (hopping) sy = 1 + Math.sin(Math.PI * Math.min(1, (now - hopping.started) / HOP_MS)) * .08
      else if (sinceLanding < 280) sy = 1 - Math.sin(Math.PI * sinceLanding / 280) * .14
      const sx = 1 + (1 - sy) * .8
      student.style.transform = `translate(${position.x.toFixed(1)}px, ${position.y.toFixed(1)}px)`
      hop.style.transform = `translateY(${(-lift).toFixed(1)}px) scale(${(sx * facing * figureScale).toFixed(3)}, ${(sy * figureScale).toFixed(3)})`

      // look toward the cursor
      const look = pointer ? Math.max(-12, Math.min(12, (pointer.x - position.x) / 30)) * facing : 0
      student.style.setProperty('--look', `${look.toFixed(1)}deg`)
    }
    raf = requestAnimationFrame(frame)
  }

  /* ---------- the reading story ---------- */
  const setStatus = (text: string, done: boolean) => {
    statusText.textContent = text
    status.classList.toggle(css.statusDone, done)
  }
  const reveal = () => {
    found = true
    plane.classList.add(css.found)
    setStatus(`${evidenceCount} lines worth keeping · ${gapCount} prompt questions unanswered`, true)
  }
  const idle = () => performance.now() - lastInteraction > 7000

  async function story() {
    for (;;) {
      found = false
      plane.classList.remove(css.found)
      student.classList.remove(css.on)
      standing?.classList.remove(css.standing)
      standing = null
      setStatus('Reading the draft against the prompt…', false)
      await wait(900); if (disposed) return

      for (let d = 0; d <= ROWS + COLS - 2; d++) {
        tiles.forEach((tile) => {
          const diagonal = Number(tile.dataset.d)
          tile.classList.toggle(css.lit, diagonal === d || diagonal === d - 1)
        })
        await wait(120); if (disposed) return
      }
      tiles.forEach((tile) => tile.classList.remove(css.lit))
      reveal()
      await wait(650); if (disposed) return
      goTo(home)
      student.classList.add(css.on)
      await wait(2600); if (disposed) return

      for (const stop of tourStops) {
        if (idle()) goTo(stop)
        await wait(2300); if (disposed) return
      }
      if (idle()) goTo(home, 'Start your revision here.')
      await wait(4200); if (disposed) return
      while (!idle()) { await wait(1000); if (disposed) return }
    }
  }

  root.addEventListener('pointermove', onMove)
  root.addEventListener('pointerleave', onLeave)
  plane.addEventListener('pointerover', onOver)
  plane.addEventListener('pointerout', onOut)
  plane.addEventListener('click', onClick)
  raf = requestAnimationFrame(frame)

  if (reduced) {
    reveal()
    requestAnimationFrame(() => { goTo(home); student.classList.add(css.on) })
  } else {
    void story()
  }

  return () => {
    disposed = true
    cancelAnimationFrame(raf)
    timers.forEach((id) => window.clearTimeout(id))
    resize.disconnect()
    root.removeEventListener('pointermove', onMove)
    root.removeEventListener('pointerleave', onLeave)
    plane.removeEventListener('pointerover', onOver)
    plane.removeEventListener('pointerout', onOut)
    plane.removeEventListener('click', onClick)
  }
}
