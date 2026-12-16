import { useEffect, useRef } from 'react'

export default function HeroBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let width = 0
    let height = 0
    let angle = 0
    let elapsed = 0
    let lastTime = 0
    let pointerX = -Infinity
    let pointerY = -Infinity
    let visible = false

    const draw = () => {
      context.clearRect(0, 0, width, height)
      const layoutWidth = Math.min(width, 1600)
      const x =
        (width - layoutWidth) / 2 + layoutWidth * (width < 700 ? 0.82 : 0.8)
      const y = height * (width < 700 ? 0.25 : 0.37)
      const radius = Math.min(width * 0.3, height * 0.33, 235)
      const pointerDistance = Math.hypot(pointerX - x, pointerY - y)
      const targetScale = Number.isFinite(pointerDistance)
        ? Math.min(1, (radius * 0.8) / Math.max(pointerDistance, 1))
        : 0
      const targetX = targetScale ? x + (pointerX - x) * targetScale : -Infinity
      const targetY = targetScale ? y + (pointerY - y) * targetScale : -Infinity
      const roll = Math.PI / 6 + angle * 0.45
      const rollCos = Math.cos(roll)
      const rollSin = Math.sin(roll)
      const angleCos = Math.cos(angle)
      const angleSin = Math.sin(angle)

      const phase = (elapsed / 6000) % 4
      const current = Math.floor(phase)
      const progress = Math.max(0, ((phase % 1) - 0.45) / 0.55)
      const blend = progress * progress * (3 - 2 * progress)
      const shape = (kind: number, latitude: number, longitude: number) => {
        const sin = Math.sin(longitude)
        const cos = Math.cos(longitude)
        const sx = Math.cos(latitude) * sin
        const sy = Math.sin(latitude)
        const sz = Math.cos(latitude) * cos
        if (kind === 0) {
          const scale =
            0.72 / Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sz))
          return [sx * scale, sy * scale, sz * scale]
        }
        if (kind === 1) return [sx, sy, sz]
        if (kind === 2) {
          const t = (latitude + Math.PI / 2) / Math.PI
          return [t * sin, 2 * t - 1, t * cos]
        }
        const ring = 0.68 + 0.3 * Math.cos(latitude * 2)
        return [ring * sin, 0.3 * Math.sin(latitude * 2), ring * cos]
      }
      const point = (latitude: number, longitude: number) => {
        const from = shape(current, latitude, longitude)
        const to = shape((current + 1) % 4, latitude, longitude)
        const worldX = from[0] + (to[0] - from[0]) * blend
        const worldY = from[1] + (to[1] - from[1]) * blend
        const worldZ = from[2] + (to[2] - from[2]) * blend
        const depth = worldZ * angleCos - worldX * angleSin
        const horizontal = radius * (worldX * angleCos + worldZ * angleSin)
        const vertical = radius * (worldY + depth * 0.28)
        const screenX = x + horizontal * rollCos - vertical * rollSin
        const screenY = y + horizontal * rollSin + vertical * rollCos
        const distance = Math.hypot(screenX - targetX, screenY - targetY)
        const bulge = Math.max(0, 1 - distance / (radius * 0.5)) * 0.18
        return {
          x: x + (screenX - x) * (1 + bulge),
          y: y + (screenY - y) * (1 + bulge),
          depth,
        }
      }

      const points = Array.from({ length: 25 }, (_, row) =>
        Array.from({ length: 24 }, (_point, lon) =>
          point(((row - 12) * Math.PI) / 24, (lon * Math.PI) / 12),
        ),
      )
      for (let lat = 0; lat < 25; lat++) {
        for (let lon = 0; lon < 24; lon++) {
          const p = points[lat][lon]
          const next = points[lat][(lon + 1) % 24]
          context.strokeStyle = `rgba(66, 49, 183, ${p.depth > 0 ? 0.31 : 0.1})`
          context.lineWidth = 0.8
          context.beginPath()
          context.moveTo(p.x, p.y)
          context.lineTo(next.x, next.y)
          if (lat < 24) {
            const below = points[lat + 1][lon]
            context.moveTo(p.x, p.y)
            context.lineTo(below.x, below.y)
          }
          context.stroke()
          if (p.depth > 0) {
            const proximity = Math.max(
              0,
              1 - Math.hypot(p.x - targetX, p.y - targetY) / (radius * 0.5),
            )
            if (proximity > 0) {
              context.strokeStyle = `rgba(66, 49, 183, ${proximity * 0.4})`
              context.beginPath()
              context.moveTo(p.x, p.y)
              context.lineTo(
                p.x + (p.x - x) * proximity * 0.25,
                p.y + (p.y - y) * proximity * 0.25 - radius * proximity * 0.08,
              )
              context.stroke()
            }
          }
        }
      }

      const horizon = y + Math.min(width * 0.25, height * 0.27, 190) * 1.05
      const gridFade = context.createLinearGradient(0, horizon, 0, height)
      gridFade.addColorStop(0, 'rgba(226, 112, 0, 0.03)')
      gridFade.addColorStop(1, 'rgba(226, 112, 0, 0.15)')
      context.strokeStyle = gridFade
      context.lineWidth = 1
      context.beginPath()
      context.moveTo(0, horizon)
      context.lineTo(width, horizon)
      context.stroke()
      for (let i = 1; i <= 32; i++) {
        context.beginPath()
        context.moveTo(0, horizon)
        context.lineTo(width * (i / 4) ** 2, height)
        context.stroke()
      }
      for (let i = 1; i <= 6; i++) {
        const lineY = horizon + (height - horizon) * (i / 6) ** 2
        context.beginPath()
        context.moveTo(0, lineY)
        context.lineTo(width, lineY)
        context.stroke()
      }
    }

    const tick = (time: number) => {
      if (lastTime) {
        const delta = Math.min(time - lastTime, 50)
        angle += delta * 0.0003
        elapsed += delta
      }
      lastTime = time
      draw()
      frame = requestAnimationFrame(tick)
    }
    const update = () => {
      cancelAnimationFrame(frame)
      lastTime = 0
      if (motion.matches) {
        pointerX = -Infinity
        pointerY = -Infinity
        elapsed = 0
        angle = 0
      }
      draw()
      if (visible && !motion.matches) frame = requestAnimationFrame(tick)
    }
    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      width = bounds.width
      height = bounds.height
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = width * ratio
      canvas.height = height * ratio
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      update()
    }
    const observer = new ResizeObserver(resize)
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      update()
    })
    const move = (event: PointerEvent) => {
      if (motion.matches || event.pointerType === 'touch') return
      const bounds = canvas.getBoundingClientRect()
      pointerX = event.clientX - bounds.left
      pointerY = event.clientY - bounds.top
    }
    const leave = (event: PointerEvent) => {
      if (!event.relatedTarget) {
        pointerX = -Infinity
        pointerY = -Infinity
      }
    }
    observer.observe(canvas)
    visibilityObserver.observe(canvas)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerout', leave)
    motion.addEventListener('change', update)
    return () => {
      observer.disconnect()
      visibilityObserver.disconnect()
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerout', leave)
      motion.removeEventListener('change', update)
      cancelAnimationFrame(frame)
    }
  }, [])

  return <canvas ref={ref} className="hero-backdrop" aria-hidden="true" />
}
