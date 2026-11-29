// Accounts, friends, blocks and direct messages for Tetrarch. Everything under /api/*.
import type { Config } from '@netlify/functions'
import { getDatabase } from '@netlify/database'
import { getUser } from '@netlify/identity'

const db = getDatabase()
type Row = Record<string, any>

const json = (body: unknown, status = 200) => Response.json(body, { status })
const fail = (status: number, error: string) => json({ error }, status)
const USERNAME = /^[a-z0-9_]{3,20}$/
const AVATAR = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/
const pair = (x: string, y: string) => (x < y ? [x, y] : [y, x])
const publicPlayer = (p: Row) => ({ username: p.username, displayName: p.display_name, avatar: p.avatar })

async function playerByName(username: unknown): Promise<Row | null> {
  if (typeof username !== 'string') return null
  const [p] = await db.sql`SELECT * FROM players WHERE username = ${username.toLowerCase()}`
  return p ?? null
}
async function blockedEitherWay(x: string, y: string) {
  const r = await db.sql`SELECT 1 FROM blocks WHERE (blocker = ${x} AND blocked = ${y}) OR (blocker = ${y} AND blocked = ${x})`
  return r.length > 0
}
async function areFriends(x: string, y: string) {
  const [a, b] = pair(x, y)
  return (await db.sql`SELECT 1 FROM friendships WHERE a = ${a} AND b = ${b}`).length > 0
}

export default async (req: Request) => {
  const user = await getUser()
  if (!user) return fail(401, 'Sign in first.')
  // Changes need a custom header, which a cross-site form or image request cannot send (CSRF guard).
  if (req.method !== 'GET' && req.headers.get('x-tetrarch') !== '1') return fail(403, 'Missing request header.')

  const url = new URL(req.url)
  const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean)
  const body: Row = req.method === 'POST' || req.method === 'PUT' ? await req.json().catch(() => ({})) : {}
  const [me] = await db.sql`SELECT * FROM players WHERE user_id = ${user.id}`
  const route = req.method + ' ' + (parts[0] ?? '')

  // Profile: create or edit. Everything else needs a profile first.
  if (route === 'GET me') {
    if (!me) return json({ player: null, email: user.email })
    const [counts] = await db.sql`SELECT
      (SELECT COUNT(*) FROM messages WHERE to_id = ${me.user_id} AND read_at IS NULL)::int AS unread,
      (SELECT COUNT(*) FROM friend_requests WHERE to_id = ${me.user_id})::int AS requests`
    return json({ player: publicPlayer(me), email: user.email, ...counts })
  }
  if (route === 'PUT me') {
    const username = String(body.username ?? me?.username ?? '').toLowerCase()
    const displayName = String(body.displayName ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 18)
    const avatar = typeof body.avatar === 'string' && body.avatar.length < 20000 && AVATAR.test(body.avatar) ? body.avatar : ''
    if (!USERNAME.test(username)) return fail(400, 'Usernames are 3 to 20 characters: lowercase letters, digits and _.')
    if (!displayName) return fail(400, 'Pick a display name.')
    const taken = await playerByName(username)
    if (taken && taken.user_id !== user.id) return fail(409, 'That username is taken.')
    const [p] = await db.sql`INSERT INTO players (user_id, username, display_name, avatar)
      VALUES (${user.id}, ${username}, ${displayName}, ${avatar})
      ON CONFLICT (user_id) DO UPDATE SET username = EXCLUDED.username, display_name = EXCLUDED.display_name, avatar = EXCLUDED.avatar
      RETURNING *`
    return json({ player: publicPlayer(p) })
  }
  if (!me) return fail(409, 'Create your profile first.')
  const myId: string = me.user_id

  if (route === 'GET search') {
    const q = (url.searchParams.get('q') ?? '').toLowerCase().replace(/[^a-z0-9_]/g, '')
    if (q.length < 2) return json({ players: [] })
    const rows = await db.sql`SELECT * FROM players p
      WHERE p.username LIKE ${q + '%'} AND p.user_id <> ${myId}
        AND NOT EXISTS (SELECT 1 FROM blocks WHERE (blocker = p.user_id AND blocked = ${myId}) OR (blocker = ${myId} AND blocked = p.user_id))
      ORDER BY p.username LIMIT 10`
    return json({ players: rows.map(publicPlayer) })
  }

  if (route === 'GET friends') {
    const friends = await db.sql`SELECT p.*,
        (SELECT COUNT(*) FROM messages m WHERE m.from_id = p.user_id AND m.to_id = ${myId} AND m.read_at IS NULL)::int AS unread
      FROM friendships f JOIN players p ON p.user_id = CASE WHEN f.a = ${myId} THEN f.b ELSE f.a END
      WHERE f.a = ${myId} OR f.b = ${myId} ORDER BY p.username`
    const incoming = await db.sql`SELECT p.* FROM friend_requests r JOIN players p ON p.user_id = r.from_id WHERE r.to_id = ${myId} ORDER BY r.created_at`
    const outgoing = await db.sql`SELECT p.* FROM friend_requests r JOIN players p ON p.user_id = r.to_id WHERE r.from_id = ${myId} ORDER BY r.created_at`
    const blocked = await db.sql`SELECT p.* FROM blocks b JOIN players p ON p.user_id = b.blocked WHERE b.blocker = ${myId} ORDER BY p.username`
    return json({
      friends: friends.map(p => ({ ...publicPlayer(p), unread: p.unread })),
      incoming: incoming.map(publicPlayer), outgoing: outgoing.map(publicPlayer), blocked: blocked.map(publicPlayer),
    })
  }

  // Everything below acts on one other player, named by username.
  const other = await playerByName(parts[0] === 'requests' || parts[0] === 'blocks' ? body.username ?? parts[1] : parts[1])
  if (!other || other.user_id === myId) return fail(404, 'No player with that username.')
  const otherId: string = other.user_id
  const [a, b] = pair(myId, otherId)

  if (route === 'POST requests' && !parts[2]) {
    if (await blockedEitherWay(myId, otherId)) return fail(404, 'No player with that username.')
    if (await areFriends(myId, otherId)) return json({ status: 'friends' })
    // If they already asked you, sending a request back accepts theirs.
    const theirs = await db.sql`DELETE FROM friend_requests WHERE from_id = ${otherId} AND to_id = ${myId} RETURNING 1`
    if (theirs.length) { await db.sql`INSERT INTO friendships (a, b) VALUES (${a}, ${b}) ON CONFLICT DO NOTHING`; return json({ status: 'friends' }) }
    await db.sql`INSERT INTO friend_requests (from_id, to_id) VALUES (${myId}, ${otherId}) ON CONFLICT DO NOTHING`
    return json({ status: 'requested' })
  }
  if (req.method === 'POST' && parts[0] === 'requests' && parts[2] === 'accept') {
    const r = await db.sql`DELETE FROM friend_requests WHERE from_id = ${otherId} AND to_id = ${myId} RETURNING 1`
    if (!r.length) return fail(404, 'That request is gone.')
    await db.sql`INSERT INTO friendships (a, b) VALUES (${a}, ${b}) ON CONFLICT DO NOTHING`
    return json({ status: 'friends' })
  }
  if (req.method === 'POST' && parts[0] === 'requests' && parts[2] === 'decline') {
    await db.sql`DELETE FROM friend_requests WHERE from_id = ${otherId} AND to_id = ${myId}`
    return json({ status: 'none' })
  }
  if (req.method === 'POST' && parts[0] === 'requests' && parts[2] === 'cancel') {
    await db.sql`DELETE FROM friend_requests WHERE from_id = ${myId} AND to_id = ${otherId}`
    return json({ status: 'none' })
  }
  if (route === 'DELETE friends') {
    await db.sql`DELETE FROM friendships WHERE a = ${a} AND b = ${b}`
    return json({ status: 'none' })
  }
  if (route === 'POST blocks') {
    await db.sql`INSERT INTO blocks (blocker, blocked) VALUES (${myId}, ${otherId}) ON CONFLICT DO NOTHING`
    await db.sql`DELETE FROM friendships WHERE a = ${a} AND b = ${b}`
    await db.sql`DELETE FROM friend_requests WHERE (from_id = ${myId} AND to_id = ${otherId}) OR (from_id = ${otherId} AND to_id = ${myId})`
    return json({ status: 'blocked' })
  }
  if (route === 'DELETE blocks') {
    await db.sql`DELETE FROM blocks WHERE blocker = ${myId} AND blocked = ${otherId}`
    return json({ status: 'none' })
  }

  if (parts[0] === 'messages') {
    if (!(await areFriends(myId, otherId))) return fail(403, 'You can only message friends.')
    if (req.method === 'GET') {
      const after = Number(url.searchParams.get('after')) || 0
      await db.sql`UPDATE messages SET read_at = NOW() WHERE from_id = ${otherId} AND to_id = ${myId} AND read_at IS NULL`
      const rows = await db.sql`SELECT id, from_id, body, invite, created_at, read_at FROM messages
        WHERE LEAST(from_id, to_id) = ${a} AND GREATEST(from_id, to_id) = ${b} AND id > ${after}
        ORDER BY id DESC LIMIT 100`
      return json({ messages: rows.reverse().map(m => ({ id: Number(m.id), mine: m.from_id === myId, body: m.body, invite: m.invite, at: m.created_at, read: !!m.read_at })) })
    }
    if (req.method === 'POST') {
      const text = String(body.body ?? '').trim().slice(0, 500)
      const invite = typeof body.invite === 'string' && /^[A-Z0-9]{5}$/.test(body.invite) ? body.invite : null
      if (!text) return fail(400, 'Write a message first.')
      const [m] = await db.sql`INSERT INTO messages (from_id, to_id, body, invite) VALUES (${myId}, ${otherId}, ${text}, ${invite}) RETURNING id`
      return json({ id: Number(m.id) }, 201)
    }
  }
  return fail(404, 'Unknown request.')
}

export const config: Config = { path: '/api/*' }
