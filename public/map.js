export function createMap(factions, number, showDetail) {
  const canvas = document.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  const tower = new Path2D('M-8 -7H-5V-4H-2V-7H2V-4H5V-7H8V-1L6 1V7H2V3A2 2 0 0 0 -2 3V7H-6V1L-8 -1Z')
  const skull = new Path2D('M-8 0A8 8 0 1 1 8 0L6 4H4V8H2V6H1V8H-1V6H-2V8H-4V4H-6Z M-1 0A2.5 2.5 0 1 0 -6 0A2.5 2.5 0 1 0 -1 0 M1 0A2.5 2.5 0 1 0 6 0A2.5 2.5 0 1 0 1 0 M0 2L-1 4H1Z')
  const destroyedLabel = '카루이가 핵 쏨'
  let castles = []
  let pairs = []
  let selected
  let width, height, scale, centerX, centerY, zoom
  let points = []
  const gold = '#ffda82'

  function fit(items, focus = false) {
    if (!items.length || !width) return
    const xs = items.map(c => c.block_x)
    const ys = items.map(c => c.block_y)
    centerX = (Math.max(...xs) + Math.min(...xs)) / 2
    centerY = (Math.max(...ys) + Math.min(...ys)) / 2
    const rangeX = Math.max(...xs) - Math.min(...xs)
    const rangeY = Math.max(...ys) - Math.min(...ys)
    const spacing = Math.min((width - 106) / (rangeX || 1), (height - 180) / (rangeY || 1))
    if (focus) zoom = Math.min(5, Math.max(1, spacing / scale))
    else {
      scale = Math.max(1, spacing)
      zoom = 1
    }
    draw()
  }

  function circle(radius, fill, stroke, lineWidth = 1) {
    ctx.beginPath()
    ctx.arc(0, 0, radius, 0, 2 * Math.PI)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = lineWidth
      ctx.stroke()
    }
  }

  function drawMarker(point) {
    const { castle, x, y, target, ally } = point
    const color = factions[castle.faction]?.color || '#aaa'
    const radius = point.radius
    ctx.save()
    ctx.translate(x, y)
    ctx.shadowColor = '#000'
    ctx.shadowBlur = 5
    if (target || ally) {
      const outline = point.reference ? '#b6c2ce' : target ? gold : '#fff'
      ctx.shadowColor = outline
      ctx.shadowBlur = point.reference ? 0 : 9
      if (point.reference) ctx.setLineDash([3, 3])
      circle(radius + point.ring, '#101416', outline, 2)
      ctx.setLineDash([])
      ctx.shadowBlur = 0
      if (target && !point.reference && point.ring >= 3) {
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = gold
          ctx.fillRect(-1.5, -radius - 8, 3, 7)
          ctx.rotate(Math.PI / 2)
        }
      }
    }
    if (selected === castle) circle(radius + 9, null, 'white', 2)
    if (castle.flags?.Destroyed) {
      circle(radius, '#20191a', '#ff7269', 1.5)
      ctx.shadowBlur = 0
      ctx.scale(radius / 10, radius / 10)
      ctx.fillStyle = '#fff5ed'
      ctx.fill(skull, 'evenodd')
    } else {
      const strength = Math.max(0, Math.min(1, castle.relative_strength))
      const thickness = Math.min(4, Math.max(1.3, radius * 0.29))
      const track = radius - thickness / 2
      circle(radius, '#10181b')
      ctx.shadowBlur = 0
      circle(track, null, '#41484c', thickness)
      ctx.beginPath()
      ctx.arc(0, 0, track, -Math.PI / 2, -Math.PI / 2 + strength * 2 * Math.PI)
      ctx.strokeStyle = color
      ctx.lineWidth = thickness
      ctx.stroke()
      ctx.scale(radius / 14, radius / 14)
      ctx.fillStyle = color
      ctx.fill(tower)
    }
    ctx.restore()
  }

  function drawLabels() {
    const labels = []
    ctx.font = 'bold 13px Arial'
    const ruins = points.filter(p => p.castle.flags?.Destroyed)
    const highlights = points.filter(p => p.target || p.ally)
    for (const point of [...ruins, ...highlights]) {
      const { x, y, castle, radius, target } = point
      const destroyed = castle.flags?.Destroyed
      const label = destroyed ? destroyedLabel : number(castle)
      ctx.font = destroyed ? 'bold 12px "Malgun Gothic", sans-serif' : 'bold 13px Arial'
      const w = ctx.measureText(label).width + 18
      const offset = radius + 24
      const side = radius + w / 2 + 5
      const positions = destroyed ? [[0, radius + 15]] : [[0, -offset], [0, offset], [-side, 0], [side, 0]]
      if (!target) positions.reverse()
      const options = positions.map(([dx, dy]) => {
        const left = x + dx - w / 2
        const top = y + dy - 11
        const overlap = points.filter(p => Math.abs(p.x - left - w / 2) < w / 2 + p.radius &&
          Math.abs(p.y - top - 11) < 11 + p.radius).length
        const blocked = labels.some(l => left < l.left + l.w + 5 && left + w + 5 > l.left && Math.abs(l.top - top) < 24)
        const outside = left < 0 || left + w > width || top < 0 || top + 22 > height
        return { left, top, score: overlap + (blocked ? 100 : 0) + (outside ? 200 : 0) }
      })
      const best = options.sort((a, b) => a.score - b.score)[0]
      labels.push({ ...best, w })
      ctx.beginPath()
      ctx.roundRect(best.left, best.top, w, 22, 5)
      ctx.fillStyle = '#101416'
      ctx.fill()
      ctx.fillStyle = destroyed ? '#ff938b' : point.reference ? '#b6c2ce' : target ? gold : '#fff'
      ctx.fillText(label, best.left + w / 2, best.top + 11)
    }
  }

  function draw() {
    ctx.clearRect(0, 0, width, height)
    const unit = scale * zoom
    const size = Math.min(12, Math.max(2, unit * 0.4))
    points = castles.map(castle => {
      const pair = pairs.find(p => p.enemy === castle)
      const target = !!pair
      const ally = pairs.some(p => p.ally === castle)
      return {
        castle, target, ally, reference: pair?.reference,
        radius: castle.flags?.Destroyed ? Math.max(8, size * 1.2) : target || ally ? Math.min(17, size * 1.45) : size,
        ring: 4,
        x: width / 2 + (castle.block_x - centerX) * unit,
        y: height / 2 + (centerY - castle.block_y) * unit
      }
    })
    const highlighted = points.filter(p => p.target || p.ally)
    for (const point of highlighted) {
      const nearest = Math.min(...highlighted.filter(p => p !== point)
        .map(p => Math.hypot(p.x - point.x, p.y - point.y)))
      point.ring = Math.min(4, nearest * 0.1)
      point.radius = Math.min(point.radius, nearest * 0.46 - point.ring)
    }
    for (const point of points) {
      if (point.target || point.ally) continue
      for (const marker of highlighted) {
        const gap = Math.hypot(point.x - marker.x, point.y - marker.y) - marker.radius - marker.ring
        point.radius = Math.min(point.radius, Math.max(2, gap - 2))
      }
    }
    const lookup = new Map(points.map(p => [p.castle.index, p]))
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.beginPath()
    for (const point of points) {
      for (const index of point.castle.adjacent_castle_indices) {
        const neighbor = lookup.get(index)
        if (!neighbor || index <= point.castle.index) continue
        ctx.moveTo(point.x, point.y)
        ctx.lineTo(neighbor.x, neighbor.y)
      }
    }
    ctx.lineWidth = 1
    ctx.strokeStyle = '#e1dbc14d'
    ctx.stroke()
    for (const { enemy, ally, reference } of pairs) {
      if (!ally) continue
      const a = lookup.get(enemy.index)
      const b = lookup.get(ally.index)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.strokeStyle = reference ? '#b6c2ce' : gold
      ctx.setLineDash([6, 4])
      ctx.lineWidth = reference ? 2 : 3
      ctx.stroke()
    }
    ctx.setLineDash([])
    points.sort((a, b) => Number(a.target || a.ally) - Number(b.target || b.ally))
    points.forEach(drawMarker)
    drawLabels()
  }

  function select(castle) {
    selected = castle
    showDetail(castle)
    draw()
  }
  function reset() {
    select(null)
    fit(castles)
  }
  function zoomAt(factor, x = width / 2, y = height / 2) {
    const next = Math.min(6, Math.max(1, zoom * factor))
    centerX += (x - width / 2) * (1 / zoom - 1 / next) / scale
    centerY -= (y - height / 2) * (1 / zoom - 1 / next) / scale
    zoom = next
    draw()
  }
  new ResizeObserver(() => {
    width = canvas.clientWidth
    height = canvas.clientHeight
    canvas.width = width * devicePixelRatio
    canvas.height = height * devicePixelRatio
    ctx.scale(devicePixelRatio, devicePixelRatio)
    fit(castles)
  }).observe(canvas)
  document.querySelector('#plus').onclick = () => zoomAt(1.35)
  document.querySelector('#minus').onclick = () => zoomAt(1 / 1.35)
  document.querySelector('#reset').onclick = reset
  canvas.onwheel = event => {
    event.preventDefault()
    zoomAt(event.deltaY < 0 ? 1.15 : 1 / 1.15, event.offsetX, event.offsetY)
  }
  let drag
  canvas.onpointerdown = event => {
    canvas.setPointerCapture(event.pointerId)
    drag = { x: event.clientX, y: event.clientY, moved: false }
  }
  canvas.onpointermove = event => {
    if (!drag) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < 4) return
    centerX -= dx / (scale * zoom)
    centerY += dy / (scale * zoom)
    drag = { x: event.clientX, y: event.clientY, moved: true }
    draw()
  }
  canvas.onpointerup = event => {
    if (drag && !drag.moved) {
      const hits = points.map(p => ({ point: p, distance: Math.hypot(event.offsetX - p.x, event.offsetY - p.y) }))
        .filter(hit => hit.distance <= hit.point.radius + 6)
        .sort((a, b) => a.distance - b.distance)
      select(hits[0]?.point.castle)
    }
    drag = null
  }
  canvas.onpointercancel = () => { drag = null }
  return {
    select,
    update(data, targets, shouldReset) {
      castles = data
      pairs = targets
      if (shouldReset) reset()
      else select(data.find(c => c.index === selected?.index))
    },
    focus({ enemy, ally }) {
      fit(ally ? [enemy, ally] : [enemy], true)
      select(enemy)
    }
  }
}
