import { createStaticServer, resolveStaticPath } from '../../src/commands/server.js'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'ava'

const makeSite = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-server-test-'))
  fs.mkdirSync(path.join(dir, 'essay'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'index.html'), '<h1>Home</h1>')
  fs.writeFileSync(path.join(dir, 'essay', 'index.html'), '<h1>Essay</h1>')
  t.teardown(() => fs.rmSync(dir, { force: true, recursive: true }))
  return dir
}

test('resolveStaticPath resolves index files and blocks directory traversal', (t) => {
  const siteDir = makeSite(t)
  t.is(resolveStaticPath(siteDir, '/'), path.join(siteDir, 'index.html'))
  t.is(resolveStaticPath(siteDir, '/essay/'), path.join(siteDir, 'essay', 'index.html'))
  t.is(resolveStaticPath(siteDir, '/missing/'), null)
  t.is(resolveStaticPath(siteDir, '/../../etc/passwd'), null)
})

test('createStaticServer serves built HTML with 200 and returns 404 for unknown routes', async (t) => {
  const siteDir = makeSite(t)
  const server = createStaticServer(siteDir)

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  t.teardown(() => new Promise((resolve) => server.close(resolve)))

  const okRes = await fetch(`http://127.0.0.1:${port}/essay/`)
  t.is(okRes.status, 200)
  t.regex(okRes.headers.get('content-type'), /text\/html/)
  t.is(await okRes.text(), '<h1>Essay</h1>')

  const notFoundRes = await fetch(`http://127.0.0.1:${port}/nope`)
  t.is(notFoundRes.status, 404)
})
