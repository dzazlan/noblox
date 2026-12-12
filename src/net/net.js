// Little Worlds family multiplayer: private rooms joined with a 4-digit code.
// Peer-to-peer (WebRTC data channels via PeerJS). The host relays messages and assigns slots.
// No chat, no public lobby: only people who know the code can join.
import { Peer } from 'peerjs';

const PREFIX = 'littleworlds-garden-v1-';
const MAX_GUESTS = 3;

/** Same-browser transport for automated tests (BroadcastChannel). */
class LocalConn {
  constructor(chanName, peer) { this.peer = peer; this.ch = new BroadcastChannel(chanName); this.handlers = {}; this.ch.onmessage = e => this.handlers.data?.(e.data); this.open = true; }
  on(ev, fn) { this.handlers[ev] = fn; if (ev === 'open') setTimeout(fn, 200); }
  // tell the other side, like a real data channel closing would
  send(d) { this.ch.postMessage(d); }
  close() { this.open = false; this.ch.close(); this.handlers.close?.(); }
}

export class Net {
  constructor() {
    this.listeners = new Set();
    this.reset();
  }
  reset() {
    this.peer = null; this.hostConn = null; this.conns = new Map(); this.role = null; this.code = null; this.myId = null;
    this.roster = []; this.status = 'offline';
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(ev, data) { for (const fn of this.listeners) fn(ev, data); }
  setStatus(s, detail) { this.status = s; this.emit('status', { status: s, detail }); }
  get online() { return this.status === 'hosting' || this.status === 'connected'; }
  get local() { return typeof location !== 'undefined' && /[?&]net=local/.test(location.search); }
  mySlot() { return this.roster.find(r => r.id === this.myId)?.slot ?? 0; }

  // ---------------------------------------------------------------- host
  host(me) {
    this.leave(true);
    this.role = 'host'; this.me = me;
    this.code = String(1000 + Math.floor(Math.random() * 9000));
    this.setStatus('starting');
    if (this.local) {
      this.myId = 'h' + this.code;
      this.lobby = new BroadcastChannel('lw-lobby-' + this.code);
      this.lobby.onmessage = e => { if (e.data?.t === 'knock') this.acceptConn(new LocalConn(`lw-${this.code}-${e.data.id}-h`, e.data.id), e.data.id); };
      this.startHosting();
      return;
    }
    this.peer = new Peer(PREFIX + this.code, { debug: 0 });
    this.peer.on('open', id => { this.myId = id; this.startHosting(); });
    this.peer.on('connection', conn => conn.on('open', () => this.acceptConn(conn, conn.peer)));
    this.peer.on('error', err => {
      if (err.type === 'unavailable-id') return this.host(me);      // code already used: pick another
      this.setStatus('error', friendly(err));
    });
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch { /* ignore */ } });
  }
  startHosting() {
    this.roster = [{ id: this.myId, slot: 0, ...this.me }];
    this.setStatus('hosting'); this.startHeartbeat();
    this.emit('roster', this.roster);
  }
  startHeartbeat() {
    clearInterval(this.hb); this.seen = new Map();
    this.hb = setInterval(() => {
      const t = Date.now();
      if (this.role === 'host') {
        this.broadcast({ t: 'ping' });
        for (const id of this.conns.keys()) if (t - (this.seen.get(id) || t) > 15000) this.dropGuest(id);
      } else if (this.role === 'guest' && this.status === 'connected') {
        try { this.hostConn.send({ t: 'ping' }); } catch { /* ignore */ }
        if (t - (this.seen.get('host') || t) > 15000) this.hostGone('Lost connection to the room.');
      }
    }, 4000);
  }
  hostGone(why) { if (this.role !== 'guest') return; this.cleanup(); this.setStatus('offline', why); this.emit('closed'); }
  acceptConn(conn, id) {
    if (this.conns.size >= MAX_GUESTS) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 200); return; }
    this.conns.set(id, conn);
    conn.on('data', d => this.onData(d, id));
    conn.on('close', () => this.dropGuest(id));
    conn.on('error', () => this.dropGuest(id));
  }
  dropGuest(id) {
    if (!this.conns.has(id)) return;
    this.conns.delete(id);
    this.roster = this.roster.filter(r => r.id !== id);
    this.broadcast({ t: 'roster', roster: this.roster });
    this.emit('roster', this.roster);
    this.emit('left', id);
  }
  freeSlot() { for (let s = 1; s <= MAX_GUESTS; s++) if (!this.roster.some(r => r.slot === s)) return s; return -1; }

  // ---------------------------------------------------------------- guest
  join(code, me) {
    this.leave(true);
    this.role = 'guest'; this.me = me; this.code = String(code).trim();
    this.setStatus('joining');
    const done = conn => {
      this.hostConn = conn;
      conn.on('data', d => this.onData(d, 'host'));
      conn.on('close', () => this.hostGone('The host left the room.'));
      conn.on('open', () => conn.send({ t: 'hello', ...me }));
    };
    if (this.local) {
      this.myId = 'g' + Math.random().toString(36).slice(2, 8);
      const lobby = new BroadcastChannel('lw-lobby-' + this.code); lobby.postMessage({ t: 'knock', id: this.myId }); lobby.close();
      done(new LocalConn(`lw-${this.code}-${this.myId}-h`, 'host'));
      this.joinTimer = setTimeout(() => { if (this.status === 'joining') { this.setStatus('error', 'No room with that code. Check the number and try again.'); this.cleanup(); } }, 4000);
      return;
    }
    this.peer = new Peer({ debug: 0 });
    this.peer.on('open', id => { this.myId = id; done(this.peer.connect(PREFIX + this.code, { reliable: true })); });
    this.peer.on('error', err => { this.setStatus('error', friendly(err)); if (this.role === 'guest' && this.status !== 'connected') this.cleanup(); });
    this.joinTimer = setTimeout(() => { if (this.status === 'joining') { this.setStatus('error', 'Could not reach that room. Is the host\'s game open?'); this.cleanup(); } }, 15000);
  }

  // ---------------------------------------------------------------- messages
  onData(d, from) {
    if (!d || typeof d !== 'object') return;
    this.seen?.set(from, Date.now());
    if (d.t === 'ping') return;
    if (d.t === 'bye') { if (this.role === 'host') this.dropGuest(from); else this.hostGone('The host left the room.'); return; }
    if (this.role === 'host') {
      if (d.t === 'hello') {
        const slot = this.freeSlot();
        if (slot < 0) return;
        this.roster = this.roster.filter(r => r.id !== from).concat({ id: from, slot, name: clean(d.name), avatar: d.avatar });
        this.conns.get(from)?.send({ t: 'welcome', you: from, roster: this.roster });
        this.broadcast({ t: 'roster', roster: this.roster }, from);
        this.emit('roster', this.roster);
        this.emit('joined', from);
        return;
      }
      // relay to everyone else (or a single target)
      const msg = { ...d, from };
      if (d.to && d.to !== this.myId) this.conns.get(d.to)?.send(msg);
      else if (!d.to) this.broadcast(msg, from);
      if (!d.to || d.to === this.myId) this.emit('msg', msg);
      return;
    }
    // guest
    if (d.t === 'welcome') { clearTimeout(this.joinTimer); this.myId = d.you; this.roster = d.roster; this.setStatus('connected'); this.startHeartbeat(); this.emit('roster', this.roster); return; }
    if (d.t === 'roster') { const before = this.roster.map(r => r.id); this.roster = d.roster; this.emit('roster', this.roster); for (const id of before) if (!this.roster.some(r => r.id === id)) this.emit('left', id); return; }
    if (d.t === 'full') { this.setStatus('error', 'That room is full (4 players).'); this.cleanup(); return; }
    if (d.to && d.to !== this.myId) return;
    this.emit('msg', { ...d, from: d.from || this.roster.find(r => r.slot === 0)?.id });
  }
  broadcast(msg, except) { for (const [id, c] of this.conns) if (id !== except && c.open !== false) { try { c.send(msg); } catch { /* ignore */ } } }
  send(msg) {
    if (!this.online) return;
    if (this.role === 'host') {
      const m = { ...msg, from: this.myId };
      if (msg.to) this.conns.get(msg.to)?.send(m); else this.broadcast(m);
    } else if (this.hostConn) { try { this.hostConn.send(msg); } catch { /* ignore */ } }
  }

  leave(silent) {
    if (this.role === 'guest' && this.hostConn) { try { this.hostConn.send({ t: 'bye' }); } catch { /* ignore */ } const c = this.hostConn; setTimeout(() => { try { c.close(); } catch { /* ignore */ } }, 150); this.hostConn = null; }
    if (this.role === 'host') this.broadcast({ t: 'bye' });
    // let the goodbye reach the others before the connections close
    const peer = this.peer, conns = [...this.conns.values()];
    this.peer = null; this.conns = new Map();
    setTimeout(() => { for (const c of conns) { try { c.close(); } catch { /* ignore */ } } if (peer) { try { peer.destroy(); } catch { /* ignore */ } } }, 300);
    this.cleanup();
    if (!silent) this.setStatus('offline');
  }
  cleanup() {
    clearTimeout(this.joinTimer); clearInterval(this.hb); this.role = null;
    if (this.hostConn) { try { this.hostConn.close(); } catch { /* ignore */ } }
    for (const c of this.conns.values()) { try { c.close(); } catch { /* ignore */ } }
    if (this.lobby) { this.lobby.close(); this.lobby = null; }
    if (this.peer) { try { this.peer.destroy(); } catch { /* ignore */ } }
    const keepStatus = this.status === 'error' ? this.status : null;
    const listeners = this.listeners;
    this.reset(); this.listeners = listeners;
    if (keepStatus) this.status = keepStatus;
    this.emit('roster', []);
  }
}

const clean = s => String(s || 'Player').replace(/[^\p{L}\p{N} '-]/gu, '').slice(0, 14) || 'Player';
function friendly(err) {
  switch (err?.type) {
    case 'peer-unavailable': return 'No room with that code. Check the number and try again.';
    case 'network': case 'server-error': case 'socket-error': case 'socket-closed': return 'Can\'t reach the internet right now.';
    case 'browser-incompatible': return 'This browser can\'t do multiplayer.';
    default: return 'Something went wrong connecting. Try again.';
  }
}
export { clean as cleanName };
