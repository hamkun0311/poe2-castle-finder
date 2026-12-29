import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

import { fetchCastles } from './api/castles.js'

const files = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript'],
  '/map.js': ['map.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
  '/terrain.webp': ['terrain.webp', 'image/webp']
}

let snapshot
let pending
let nextFetch = 0

async function update() {
  snapshot = await fetchCastles()
  nextFetch = Date.now() + 300000
}

async function castles(force) {
  if (Date.now() >= nextFetch || (force && Date.now() - snapshot?.updated >= 15000)) {
    pending ??= update().catch(error => {
      console.error(error.message)
      nextFetch = Date.now() + 30000
      if (snapshot) snapshot.stale = true
    }).finally(() => { pending = null })
    await pending
  }
  return snapshot
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (url.pathname === '/api/castles') {
    const result = await castles(url.searchParams.has('refresh'))
    res.writeHead(result ? 200 : 503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    return res.end(JSON.stringify(result ?? { error: 'GGG unavailable' }))
  }
  const file = files[url.pathname]
  if (file) {
    try {
      const contents = await readFile(new URL('public/' + file[0], import.meta.url))
      res.writeHead(200, { 'Content-Type': file[1] })
      return res.end(contents)
    } catch (error) {
      console.error(error.message)
    }
  }
  res.writeHead(404).end()
}).listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', function () {
  console.log('http://localhost:' + this.address().port)
})
