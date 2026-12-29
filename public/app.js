import { createMap } from './map.js'

const factions = {
  Ezomyte: {
    name: '에조미어', color: '#60b6fc',
    crest: 'M16 1 19 10 30 5 25 17 16 30 7 17 2 5 13 10ZM16 9 12 16 16 23 20 16Z'
  },
  Maraketh: {
    name: '마라케스', color: '#f1b652',
    crest: 'M16 1 20 10 30 7 24 16 30 25 20 22 16 31 12 22 2 25 8 16 2 7 12 10ZM16 10 10 16 16 22 22 16Z'
  },
  Karui: {
    name: '카루이', color: '#ff7269',
    crest: 'M2 2 12 9 16 4 20 9 30 2 26 16 16 30 6 16ZM6 9 11 16 13 13ZM26 9 19 13 21 16ZM16 15 13 19 16 23 19 19Z'
  }
}
const byId = id => document.getElementById(id)
const number = castle => '#' + (castle.index + 1)
const power = castle => (castle.relative_strength * 100).toFixed(2) + '%'
const active = castle => !castle.flags?.Destroyed
const distance = (a, b) => Math.hypot(a.block_x - b.block_x, a.block_y - b.block_y)
const map = createMap(factions, number, showDetail)
let own = 'Karui'
let adjacentOnly = true
let castles = []
let pairs = []
let loading = false

function getTargets() {
  const allies = castles.filter(c => active(c) && c.faction === own)
  const byStrength = (a, b) => a.enemy.relative_strength - b.enemy.relative_strength ||
    a.enemy.index - b.enemy.index
  return Object.keys(factions).filter(key => key !== own).map(key => {
    const enemies = castles.filter(c => active(c) && c.faction === key)
    const candidates = enemies.map(enemy => {
      const nearest = [...allies].sort((a, b) =>
        distance(enemy, a) - distance(enemy, b) || a.index - b.index
      )
      const ally = adjacentOnly ? nearest.find(a =>
        enemy.adjacent_castle_indices.includes(a.index) || a.adjacent_castle_indices.includes(enemy.index)
      ) : nearest[0]
      const closest = ally || nearest[0]
      return {
        enemy, ally: closest, distance: closest && distance(enemy, closest),
        reference: adjacentOnly && !ally
      }
    })
    const targets = candidates.filter(c => !c.reference)
    if (targets.length) return targets.sort(byStrength)[0]
    return candidates.sort((a, b) => a.distance - b.distance || byStrength(a, b))[0]
  }).filter(Boolean)
}

function render(reset) {
  pairs = getTargets()
  byId('total').textContent = castles.length + '개'
  byId('count').textContent = pairs.filter(p => !p.reference).length
  byId('reference').hidden = !pairs.some(p => p.reference)
  document.querySelector('footer').textContent = adjacentOnly
    ? '직접 연결된 성 중 최저 전력 · 블록 직선거리'
    : '상대 진영별 최저 전력 · 블록 직선거리'
  byId('factions').innerHTML = Object.entries(factions).map(([key, faction]) => {
    const count = castles.filter(c => active(c) && c.faction === key).length
    return `<button style="--color:${faction.color}" data-faction="${key}" aria-pressed="${key === own}">
      <svg class="crest" viewBox="0 0 32 32"><path fill-rule="evenodd" d="${faction.crest}"/></svg>
      <strong>${faction.name}</strong><span>${count}개</span><i></i>
    </button>`
  }).join('')
  byId('pairs').innerHTML = pairs.map(({ enemy, ally, distance, reference }, index) => {
    const faction = factions[enemy.faction]
    return `<button class="pair" data-pair="${index}" style="--color:${faction.color};--ally:${factions[own].color}">
      <span class="row"><b><i></i>${faction.name} <em>${number(enemy)}</em></b>
        ${reference ? '<span class="note">참고용</span>' : ''}
        <svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></span>
      <span class="row strength">${reference ? '인접 성 없음' : '상대 전력'} <strong>${power(enemy)}</strong></span>
      <span class="bar"><i style="width:${power(enemy)}"></i></span>
      <span class="row nearby"><span>${adjacentOnly && !reference ? '인접 아군 성' : '가까운 아군 성'}</span>
        ${ally ? `<b>${number(ally)}</b><span class="distance">${Number(distance.toFixed(2))} 블록</span>` : '없음'}
      </span>
    </button>`
  }).join('') || '<p>표시할 공략 대상이 없습니다.</p>'
  map.update(castles, pairs, reset)
}

function showDetail(castle) {
  const detail = byId('detail')
  detail.hidden = !castle
  if (!castle) return
  const faction = factions[castle.faction]
  detail.style.setProperty('--color', faction?.color || '#aaa')
  detail.innerHTML = `<button aria-label="닫기">×</button>
    <strong>${faction?.name || '미확인'} ${number(castle)}</strong>
    <span>${active(castle) ? '상대 전력 ' + power(castle) : '☠︎ 파괴된 성 · 카루이가 핵 쏨'}</span>
    <span>좌표 (${castle.block_x}, ${castle.block_y}) · 지휘관 ${castle.commanders}명</span>
    <span class="owner"></span>`
  detail.querySelector('.owner').textContent = castle.account || ''
  detail.querySelector('button').onclick = () => map.select(null)
}

byId('mode').onclick = event => {
  const button = event.target.closest('button')
  if (!button) return
  adjacentOnly = button.dataset.mode === 'adjacent'
  for (const option of byId('mode').children) option.setAttribute('aria-pressed', option === button)
  render(true)
}
byId('factions').onclick = event => {
  const button = event.target.closest('button')
  if (!button) return
  own = button.dataset.faction
  render(true)
  byId('factions').querySelector('[aria-pressed=true]').focus({ preventScroll: true })
}
byId('pairs').onclick = event => {
  const button = event.target.closest('button')
  if (!button) return
  map.focus(pairs[button.dataset.pair])
  if (innerWidth <= 760) byId('atlas').scrollIntoView({ block: 'start' })
}

async function load(force = false) {
  if (loading) return
  loading = byId('refresh').disabled = true
  const status = document.querySelector('.status')
  try {
    const response = await fetch(force ? '/api/castles?refresh' : '/api/castles')
    if (!response.ok) throw new Error()
    const { data, updated, stale } = await response.json()
    const time = new Date(updated).toLocaleTimeString('ko-KR', {
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    })
    status.classList.toggle('error', !!stale)
    byId('time').textContent = stale ? `연결 오류 · ${time} 기준` : `GGG API · ${time}`
    if (updated !== load.updated) {
      castles = data
      render(!load.updated)
      load.updated = updated
    }
  } catch {
    status.classList.add('error')
    byId('time').textContent = 'GGG API 연결 실패'
  } finally {
    loading = byId('refresh').disabled = false
  }
}
byId('refresh').onclick = () => load(true)
load()
setInterval(load, 300000)
