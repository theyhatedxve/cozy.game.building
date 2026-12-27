export function createMockBackend() {
  const users = {
    'host@example.test': 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'guest@example.test': 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'third@example.test': 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  };
  const profiles = new Map();
  const rooms = new Map();
  const photos = new Map();
  const photoRows = [];
  let forceHostStale = false;
  let codeCounter = 10;

  function uidFromAuth(headers) {
    const token = (headers['authorization'] || '').replace(/^Bearer\s+/i, '');
    return Object.values(users).includes(token) ? token : users['host@example.test'];
  }

  async function handle(route) {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === 'https://localhost') {
      if (url.pathname === '/') return route.fulfill({ path: 'dist/index.html' });
      if (/^\/assets\/[\w.-]+$/.test(url.pathname)) return route.fulfill({ path: 'dist' + url.pathname });
    }
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': '*',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });

    if (url.pathname.startsWith('/auth/v1/')) {
      if (url.pathname.endsWith('logout')) return route.fulfill({ status: 204, headers });
      const body = req.postDataJSON?.() ?? {};
      const email = body.email || 'host@example.test';
      const id = users[email] ?? users['host@example.test'];
      const user = { id, email, aud: 'authenticated' };
      return route.fulfill({
        headers,
        json: { user, access_token: id, refresh_token: id, expires_in: 3600, token_type: 'bearer' },
      });
    }

    const uid = uidFromAuth(req.headers());

    if (url.pathname.startsWith('/storage/v1/object/')) {
      const clean = url.pathname.replace(/^\/storage\/v1\/object\/(?:authenticated\/)?room-photos\//, '');
      if (req.method() === 'POST') {
        photos.set(clean, req.postDataBuffer() ?? Buffer.alloc(0));
        return route.fulfill({ headers, json: { Key: 'room-photos/' + clean } });
      }
      const buf = photos.get(clean);
      if (!buf) return route.fulfill({ status: 404, headers });
      return route.fulfill({ headers: { ...headers, 'Content-Type': 'image/jpeg' }, body: buf });
    }

    if (url.pathname === '/rest/v1/profiles') {
      return route.fulfill({ headers, json: profiles.get(uid) ?? null });
    }
    if (url.pathname === '/rest/v1/room_photos') {
      return route.fulfill({ headers, json: photoRows });
    }

    if (!url.pathname.startsWith('/rest/v1/rpc/')) return route.abort();
    const fn = url.pathname.split('/').pop();
    const args = req.postDataJSON?.() ?? {};

    if (fn === 'save_profile') {
      profiles.set(uid, { id: uid, display_name: args.p_display_name, appearance: args.p_appearance });
      return route.fulfill({ headers, json: new Date().toISOString() });
    }
    if (fn === 'prepare_room') {
      if (!rooms.has(args.p_room_id)) {
        rooms.set(args.p_room_id, {
          id: args.p_room_id, ownerId: uid, revision: 0, enabled: false,
          sessionId: null, joinCode: null, snapshot: null, guestId: null, claims: [], ops: new Map(),
        });
      }
      const r = rooms.get(args.p_room_id);
      return route.fulfill({ headers, json: { roomId: r.id, revision: r.revision } });
    }
    if (fn === 'start_session') {
      const r = rooms.get(args.p_room_id);
      r.enabled = true;
      r.revision = Math.max(1, r.revision);
      r.snapshot = args.p_snapshot;
      r.sessionId = r.sessionId || `11111111-2222-4333-8444-0000000000${++codeCounter}`;
      r.joinCode = r.joinCode || `COZY${codeCounter}`;
      return route.fulfill({
        headers,
        json: { diverged: false, roomId: r.id, sessionId: r.sessionId, joinCode: r.joinCode, revision: r.revision },
      });
    }
    if (fn === 'join_room') {
      const r = [...rooms.values()].find(x => x.enabled && x.joinCode === args.p_code);
      if (!r) return route.fulfill({ status: 400, headers, json: { message: 'Invalid or inactive room code' } });
      if (r.guestId && r.guestId !== uid) {
        return route.fulfill({ status: 400, headers, json: { message: 'This room already has a guest' } });
      }
      r.guestId = uid;
      return route.fulfill({ headers, json: { roomId: r.id, sessionId: r.sessionId, revision: r.revision, snapshot: r.snapshot } });
    }
    if (fn === 'read_room') {
      const r = rooms.get(args.p_room_id);
      if (!r || (r.ownerId !== uid && (!r.enabled || r.guestId !== uid || r.sessionId !== args.p_session_id))) {
        return route.fulfill({ status: 400, headers, json: { message: 'Session access ended' } });
      }
      return route.fulfill({
        headers,
        json: { roomId: r.id, sessionId: r.sessionId, revision: r.revision, multiplayerEnabled: r.enabled, snapshot: r.snapshot, claims: r.claims },
      });
    }
    if (fn === 'heartbeat') {
      const r = rooms.get(args.p_room_id);
      if (!r || !r.enabled) {
        return route.fulfill({ status: 400, headers, json: { message: 'Session ended' } });
      }
      if (r.sessionId !== args.p_session_id || (uid !== r.ownerId && uid !== r.guestId)) {
        return route.fulfill({ status: 400, headers, json: { message: 'Removed from session' } });
      }
      return route.fulfill({
        headers,
        json: { revision: r.revision, hostStale: forceHostStale, graceSeconds: 58, guestId: r.guestId, claims: r.claims },
      });
    }
    if (fn === 'set_claim') {
      const r = rooms.get(args.p_room_id);
      if (forceHostStale) return route.fulfill({ status: 400, headers, json: { message: 'Host unreachable' } });
      if (!args.p_acquire) {
        r.claims = r.claims.filter(c => !(c.itemId === args.p_item_id && c.slot === args.p_slot && c.userId === uid));
        return route.fulfill({ headers, json: { ok: true } });
      }
      const held = r.claims.find(c => c.itemId === args.p_item_id && c.slot === args.p_slot && c.userId !== uid);
      if (held) return route.fulfill({ status: 400, headers, json: { message: 'Reserved by your partner' } });
      r.claims = r.claims.filter(c => !(c.itemId === args.p_item_id && c.slot === args.p_slot));
      r.claims.push({ itemId: args.p_item_id, slot: args.p_slot, userId: uid });
      return route.fulfill({ headers, json: { ok: true } });
    }
    if (fn === 'apply_edit') {
      const env = args.p_envelope;
      const r = rooms.get(env.roomId);
      if (forceHostStale) return route.fulfill({ status: 400, headers, json: { message: 'Host unreachable' } });
      if (r.ops.has(env.operationId)) {
        return route.fulfill({ headers, json: { stale: false, operationId: env.operationId, revision: r.ops.get(env.operationId), snapshot: r.snapshot } });
      }
      if (r.revision !== env.expectedRevision) {
        return route.fulfill({ headers, json: { stale: true, revision: r.revision, snapshot: r.snapshot } });
      }
      const blocked = env.targetId && r.claims.some(c => c.itemId === env.targetId && c.userId !== uid);
      if (blocked) return route.fulfill({ status: 400, headers, json: { message: 'Item in use by partner' } });
      r.revision += 1;
      r.snapshot = env.snapshot;
      r.ops.set(env.operationId, r.revision);
      r.claims = r.claims.filter(c => !(c.itemId === env.targetId && c.slot === 0 && c.userId === uid));
      return route.fulfill({ headers, json: { stale: false, operationId: env.operationId, revision: r.revision, snapshot: r.snapshot } });
    }
    if (fn === 'register_photo') {
      photoRows.push({ id: args.p_photo_id, room_id: args.p_room_id, object_path: args.p_object_path });
      return route.fulfill({ headers, json: { photoId: args.p_photo_id } });
    }
    if (fn === 'kick_guest') {
      const r = rooms.get(args.p_room_id);
      r.claims = r.claims.filter(c => c.userId === r.ownerId);
      r.guestId = null;
      r.sessionId = `11111111-2222-4333-8444-0000000000${++codeCounter}`;
      r.joinCode = `COZY${codeCounter}`;
      return route.fulfill({ headers, json: { sessionId: r.sessionId, joinCode: r.joinCode } });
    }
    if (fn === 'end_session') {
      const r = rooms.get(args.p_room_id);
      r.enabled = false;
      r.joinCode = null;
      r.sessionId = null;
      r.guestId = null;
      r.claims = [];
      return route.fulfill({ headers, json: { revision: r.revision, snapshot: r.snapshot } });
    }
    if (fn === 'leave_room') {
      const r = rooms.get(args.p_room_id);
      if (r) { r.guestId = null; r.claims = r.claims.filter(c => c.userId !== uid); }
      return route.fulfill({ headers, json: {} });
    }
    return route.abort();
  }

  return { handle, setHostStale(v) { forceHostStale = v; } };
}
