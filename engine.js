// Tetrarch rules engine. Two modes:
//  '2v2'  10x8 board (files a-j), four seats in turn order 0 White 1 (a-e army), 1 Black 1 (a-e),
//         2 White 2 (f-j), 3 Black 2 (f-j). No check: capturing either enemy king wins.
//  '1v1'  classic 8x8 chess, seats 0 White, 1 Black, with check, checkmate and stalemate.
// Square index = rank * width + file.
(function (root) {
  const H = 8, FILES = 'abcdefghij';
  const SEATS = ['White 1', 'Black 1', 'White 2', 'Black 2'];
  const TEAMS = ['White', 'Black'];
  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const KING = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const team = s => s % 2;
  const width = g => g.w || 10; // tables saved before 1v1 existed have no w
  const classic = g => g.mode === '1v1';
  const nSeats = g => (classic(g) ? 2 : 4);
  const seatName = (g, s) => (classic(g) ? TEAMS[s] : SEATS[s]);
  const sqName = (i, w = 10) => FILES[i % w] + (Math.floor(i / w) + 1);
  const clone = g => JSON.parse(JSON.stringify(g));

  function newGame(mode = '2v2') {
    const w = mode === '1v1' ? 8 : 10, board = Array(w * H).fill(null), back = w === 8 ? 'rnbqkbnr' : 'rnbqkkqbnr';
    let id = 0;
    for (let f = 0; f < w; f++) {
      const ws = w === 8 ? 0 : f < 5 ? 0 : 2, bs = w === 8 ? 1 : f < 5 ? 1 : 3;
      board[f] = { id: id++, k: back[f], s: ws };
      board[w + f] = { id: id++, k: 'p', s: ws };
      board[6 * w + f] = { id: id++, k: 'p', s: bs };
      board[7 * w + f] = { id: id++, k: back[f], s: bs };
    }
    return { mode, w, board, turn: 0, ep: null, history: [], result: null };
  }

  // Moves by piece movement alone (no check filtering). noCastle stops attack tests recursing.
  function pseudo(g, from, noCastle) {
    const p = g.board[from];
    if (!p) return [];
    const W = width(g), out = [], f0 = from % W, r0 = Math.floor(from / W), t = team(p.s);
    const at = (f, r) => (f >= 0 && f < W && r >= 0 && r < H ? r * W + f : -1);
    const add = (to, extra) => out.push(Object.assign({ from, to }, extra));
    const enemy = q => q && team(q.s) !== t;
    const step = (dirs, slide) => {
      for (const [df, dr] of dirs) {
        for (let f = f0 + df, r = r0 + dr, to; (to = at(f, r)) >= 0; f += df, r += dr) {
          const q = g.board[to];
          if (!q) add(to);
          else { if (enemy(q)) add(to); break; } // own team (you or partner) blocks, never captured
          if (!slide) break;
        }
      }
    };
    if (p.k === 'n') step(KNIGHT, false);
    if (p.k === 'b') step(KING.slice(4), true);
    if (p.k === 'r') step(KING.slice(0, 4), true);
    if (p.k === 'q') step(KING, true);
    if (p.k === 'k') {
      step(KING, false);
      // 2v2: outward only, toward your own rook. 1v1: both sides, never out of or through check.
      const kf = classic(g) ? 4 : p.s < 2 ? 4 : 5;
      const rooks = classic(g) ? [0, W - 1] : [p.s < 2 ? 0 : 9];
      for (const rf of noCastle || p.m || f0 !== kf ? [] : rooks) {
        const dir = rf > kf ? 1 : -1, rook = g.board[at(rf, r0)];
        let ok = rook && rook.k === 'r' && rook.s === p.s && !rook.m;
        for (let f = kf + dir; ok && f !== rf; f += dir) ok = !g.board[at(f, r0)];
        if (ok && classic(g)) ok = !attacked(g, from, t) && !attacked(g, at(kf + dir, r0), t);
        if (ok) add(at(kf + 2 * dir, r0), { castle: at(rf, r0), rookTo: at(kf + dir, r0) });
      }
    }
    if (p.k === 'p') {
      const dr = t === 0 ? 1 : -1, one = at(f0, r0 + dr);
      if (one >= 0 && !g.board[one]) {
        add(one);
        const two = at(f0, r0 + 2 * dr);
        if (r0 === (t === 0 ? 1 : 6) && !g.board[two]) add(two, { double: true });
      }
      for (const df of [-1, 1]) {
        const to = at(f0 + df, r0 + dr);
        if (to < 0) continue;
        if (enemy(g.board[to])) add(to);
        else if (g.ep && g.ep.sq === to && enemy(g.board[g.ep.cap])) add(to, { ep: g.ep.cap });
      }
    }
    return out;
  }

  // Could team t's enemies capture on `sq`? A stand-in piece makes pawn diagonals count on empty squares.
  function attacked(g, sq, t) {
    const h = Object.assign({}, g, { board: g.board.slice() });
    h.board[sq] = { k: 'x', s: t };
    return h.board.some((q, j) => q && team(q.s) !== t && pseudo(h, j, true).some(m => m.to === sq));
  }
  const kingAttacked = (g, t) => g.board.some((p, i) => p && p.k === 'k' && team(p.s) === t && attacked(g, i, t));

  function applyRaw(g, mv) {
    const n = clone(g), b = n.board, pc = b[mv.from], W = width(g);
    let cap = b[mv.to];
    if (mv.ep != null) { cap = b[mv.ep]; b[mv.ep] = null; }
    b[mv.to] = pc; b[mv.from] = null; pc.m = true;
    if (mv.castle != null) { b[mv.rookTo] = b[mv.castle]; b[mv.castle] = null; b[mv.rookTo].m = true; }
    const promo = pc.k === 'p' && Math.floor(mv.to / W) === (team(pc.s) === 0 ? H - 1 : 0);
    if (promo) pc.k = 'q';
    n.ep = mv.double ? { sq: (mv.from + mv.to) / 2, cap: mv.to } : null;
    return { n, cap, promo };
  }

  // Legal moves of the piece on `from` (in 1v1, moves that leave your king in check are removed).
  function movesFrom(g, from) {
    const p = g.board[from];
    if (!p) return [];
    const all = pseudo(g, from);
    return classic(g) ? all.filter(m => !kingAttacked(applyRaw(g, m).n, team(p.s))) : all;
  }

  function legalMoves(g, seat) {
    if (g.result) return [];
    const out = [];
    g.board.forEach((p, i) => { if (p && p.s === seat) out.push(...movesFrom(g, i)); });
    return out;
  }

  // Returns the new game, or null if the move is illegal for the seat whose turn it is.
  function play(g, from, to) {
    const p = g.board[from];
    if (g.result || !p || p.s !== g.turn) return null;
    const mv = movesFrom(g, from).find(m => m.to === to);
    if (!mv) return null;
    const { n, cap, promo } = applyRaw(g, mv);
    const h = { seat: p.s, k: p.k, from, to, cap: cap ? cap.k : null, castle: mv.castle != null, promo };
    n.history.push(h);
    if (cap && cap.k === 'k') n.result = { winner: team(p.s), reason: seatName(g, p.s) + ' captured the king on ' + sqName(to, width(g)) };
    else advance(n);
    if (classic(n)) { h.check = kingAttacked(n, team(n.turn)); h.mate = !!(n.result && n.result.winner != null); }
    return n;
  }

  function advance(n) {
    if (classic(n)) {
      n.turn = 1 - n.turn;
      if (legalMoves(n, n.turn).length) return;
      n.result = kingAttacked(n, n.turn)
        ? { winner: 1 - n.turn, reason: TEAMS[1 - n.turn] + ' checkmated ' + TEAMS[n.turn] }
        : { winner: null, reason: 'Stalemate' };
      return;
    }
    // 2v2: next seat in rotation; a seat with no legal move passes automatically.
    for (let i = 0; i < 4; i++) {
      n.turn = (n.turn + 1) % 4;
      if (legalMoves(n, n.turn).length) return;
      n.history.push({ seat: n.turn, pass: true });
      n.ep = null;
    }
    n.result = { winner: null, reason: 'Nobody can move' };
  }

  function resign(g, seat) {
    const n = clone(g);
    n.result = { winner: 1 - team(seat), reason: seatName(g, seat) + ' resigned' };
    return n;
  }

  // Squares of kings an enemy piece attacks right now (red glow; in 1v1 that is check).
  function kingsInDanger(g) {
    return g.board.map((p, i) => (p && p.k === 'k' && attacked(g, i, team(p.s)) ? i : -1)).filter(i => i >= 0);
  }

  // Greedy bot: grab material and kings, avoid hanging its own pieces to the next player.
  function botMove(g) {
    const seat = g.turn, val = k => (k === 'k' ? 100 : VALUE[k]);
    let best = null, bestScore = -Infinity;
    for (const m of legalMoves(g, seat)) {
      const n = play(g, m.from, m.to), cap = g.board[m.ep != null ? m.ep : m.to];
      let score = Math.random() + (cap ? val(cap.k) * 10 : 0) + (m.castle != null ? 2 : 0);
      if (n.result) score += n.result.winner === team(seat) ? 1e4 : n.result.winner == null ? -50 : -1e4;
      else {
        let threat = 0; // biggest piece of ours the next player could take
        n.board.forEach((q, j) => { if (q && q.s === n.turn) pseudo(n, j, true).forEach(x => { const v = n.board[x.to]; if (v && team(v.s) === team(seat)) threat = Math.max(threat, val(v.k)); }); });
        score -= threat * 8;
        if (n.history.at(-1).check) score += 3;
      }
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return best;
  }

  function notation(h, w = 10) {
    if (h.pass) return 'pass';
    const end = h.cap === 'k' || h.mate ? '#' : h.check ? '+' : '';
    if (h.castle) return (w === 8 && h.to % w === 2 ? 'O-O-O' : 'O-O') + end;
    return (h.k === 'p' ? '' : h.k.toUpperCase()) + sqName(h.from, w) + (h.cap ? 'x' : '–') + sqName(h.to, w) + (h.promo ? '=Q' : '') + end;
  }

  function material(g) {
    const m = [0, 0];
    g.board.forEach(p => { if (p) m[team(p.s)] += VALUE[p.k]; });
    return m;
  }

  const api = { H, SEATS, TEAMS, team, width, classic, nSeats, seatName, sqName, newGame, movesFrom, legalMoves, play, resign, kingsInDanger, botMove, notation, material };
  if (typeof module !== 'undefined') module.exports = api; else root.Tetrarch = api;
})(this);
