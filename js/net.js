// Serverless live multiplayer over WebRTC (peer-to-peer).
// Signaling happens over public Nostr relays through Trystero, so GitHub Pages
// (a static host) is all you need. No server of your own.
const APP_ID = 'zigzag-github-pages-p2p-v1';
// Same well-known relays that work for Paintwo
const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.band', 'wss://nostr.mom', 'wss://relay.snort.social', 'wss://offchain.pub'];

export class Net {
  constructor(h) {
    this.h = h;            // handlers: onPeers, onState, onGo, onDead, onStatus
    this.room = null;
    this.peers = {};       // peerId -> {name,color,skin}
    this.selfId = 'me';
    this.me = null;
    this.code = null;
  }

  get connected() { return !!this.room; }
  get count() { return Object.keys(this.peers).length + 1; }

  async join(code, me) {
    await this.leave();
    this.code = code;
    this.me = me;
    this.h.onStatus?.('Connecting…');
    let joinRoom;
    try {
      ({ joinRoom } = await import('../vendor/trystero.js'));
    } catch (e) {
      this.h.onStatus?.('Multiplayer library failed to load');
      throw e;
    }
    const room = joinRoom({ appId: APP_ID, identity: 'none', relayUrls: RELAYS, relayRedundancy: RELAYS.length }, 'room-' + code);
    this.room = room;
    try { this.selfId = (await room.getSelf()).peerId; } catch { this.selfId = 'me-' + Math.random().toString(36).slice(2, 8); }

    const mk = n => room.makeAction(n);
    this.aHi = mk('hi');
    this.aSt = mk('st');
    this.aGo = mk('go');
    this.aDd = mk('dd');

    this.aHi.onMessage((d, { peerId }) => {
      this.peers[peerId] = { name: String(d.name || 'Player').slice(0, 12), color: d.color, skin: d.skin | 0 };
      this.h.onPeers?.();
      this.status();
    });
    this.aSt.onMessage((d, { peerId }) => this.h.onState?.(peerId, d));
    this.aGo.onMessage((d, { peerId }) => this.h.onGo?.(d, peerId));
    this.aDd.onMessage((d, { peerId }) => this.h.onDead?.(peerId, d));

    room.onPeerJoin(({ peerId }) => {
      this.aHi.send(this.me, { target: peerId }).catch(() => {});
    });
    room.onPeerLeave(({ peerId }) => {
      delete this.peers[peerId];
      this.h.onLeave?.(peerId);
      this.h.onPeers?.();
      this.status();
    });
    room.onError?.(err => {
      if (err.code === 'peer-connect-failed') this.h.onStatus?.('A player could not connect directly (strict network/NAT).');
    });
    this.status();
  }

  status() {
    const n = this.count;
    this.h.onStatus?.(n === 1 ? 'Waiting for players… share the link' : `${n} players in room`);
  }

  updateMe(me) {
    this.me = me;
    if (this.room) this.aHi.send(me).catch(() => {});
  }

  sendState(arr) { if (this.room) this.aSt.send(arr).catch(() => {}); }
  sendGo(d) { if (this.room) this.aGo.send(d).catch(() => {}); }
  sendDead(d) { if (this.room) this.aDd.send(d).catch(() => {}); }

  async leave() {
    if (this.room) { try { await this.room.leave(); } catch {} }
    this.room = null;
    this.peers = {};
    this.code = null;
  }
}
