const endpoint = 'https://web.poecdn.com/api/endgame-castles/Conquerors%20of%20Wraeclast'

export async function fetchCastles() {
  const response = await fetch(endpoint, { signal: AbortSignal.timeout(10000) })
  if (!response.ok) throw new Error('GGG HTTP ' + response.status)
  const { data } = await response.json()
  if (!Array.isArray(data) || !data.length || data.some(c =>
    ![c.index, c.block_x, c.block_y, c.relative_strength].every(Number.isFinite) ||
    !Array.isArray(c.adjacent_castle_indices) || !c.faction
  )) throw new Error('Invalid castle data')
  return { data, updated: Date.now() }
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')
  try {
    const snapshot = await fetchCastles()
    const ttl = new URL(req.url, 'http://localhost').searchParams.has('refresh') ? 15 : 300
    res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=' + ttl)
    res.end(JSON.stringify(snapshot))
  } catch (error) {
    console.error(error.message)
    res.statusCode = 503
    res.end(JSON.stringify({ error: 'GGG unavailable' }))
  }
}
