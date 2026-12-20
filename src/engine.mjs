export const HUMAN = 0;
export const BOT = 1;
export const SUITS = Object.freeze({ S: ['♠', 'Spades'], H: ['♥', 'Hearts'], C: ['♣', 'Clubs'], D: ['♦', 'Diamonds'] });
export const rankText = rank => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[rank] ?? String(rank));
export const DECK = Object.freeze(Object.keys(SUITS).flatMap(suit => Array.from({ length: 9 }, (_, i) => suit + (i + 6))));
export const suitOf = id => id[0];
export const rankOf = id => Number(id.slice(1));
export const cardLabel = id => rankText(rankOf(id)) + ' of ' + SUITS[suitOf(id)][1];

export function beats(cover, attack, trump) {
  const c = suitOf(cover), a = suitOf(attack);
  return c === a ? rankOf(cover) > rankOf(attack) : c === trump && a !== trump;
}

export function createGame({ random = Math.random, deck, revision = 0 } = {}) {
  const cards = deck ? [...deck] : [...DECK];
  if (deck) {
    if (cards.length !== DECK.length || new Set(cards).size !== DECK.length || cards.some(id => !DECK.includes(id))) {
      throw new TypeError('Fixture deck must contain all 36 cards exactly once.');
    }
  } else {
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
  }
  const hands = [[], []];
  for (let i = 0; i < 12; i++) hands[1 - i % 2].push(cards[i]);
  const faceUp = cards[12];
  const stock = [...cards.slice(13), faceUp];
  const trump = suitOf(faceUp);
  const lowest = hands.flat().filter(id => suitOf(id) === trump).sort((a, b) => rankOf(a) - rankOf(b))[0];
  const attacker = lowest ? Number(hands[BOT].includes(lowest)) : BOT;
  return {
    hands, stock, faceUp, trump, discard: [], attacker, defender: 1 - attacker,
    cap: 6, table: [], phase: 'open', revision, outcome: null,
    events: [{ type: 'deal', actor: attacker, lowest: lowest ?? null }]
  };
}

export function actorOf(state) {
  return state.phase === 'finished' ? null : state.phase === 'defend' ? state.defender : state.attacker;
}

function throwCards(state) {
  if (state.table.length >= state.cap) return [];
  const ranks = new Set(state.table.flatMap(({ attack, cover }) => cover ? [rankOf(attack), rankOf(cover)] : [rankOf(attack)]));
  return state.hands[state.attacker].filter(id => ranks.has(rankOf(id)));
}

export function legalActions(state, playerId) {
  if (playerId == null || actorOf(state) !== playerId) return [];
  const action = (type, card) => card ? { type, card, actor: playerId, revision: state.revision } : { type, actor: playerId, revision: state.revision };
  if (state.phase === 'open') return state.hands[playerId].map(id => action('attack', id));
  if (state.phase === 'defend') {
    const { attack } = state.table.at(-1);
    return [...state.hands[playerId].filter(id => beats(id, attack, state.trump)).map(id => action('cover', id)), action('take')];
  }
  return [...throwCards(state).map(id => action('throw', id)), action('done')];
}

function settle(next, pickup) {
  const { attacker, defender, hands, stock } = next;
  const cards = next.table.flatMap(({ attack, cover }) => cover ? [attack, cover] : [attack]);
  (pickup ? hands[defender] : next.discard).push(...cards);
  next.table = [];
  const draws = [0, 0];
  for (const seat of [attacker, defender]) {
    while (hands[seat].length < 6 && stock.length) {
      hands[seat].push(stock.shift());
      draws[seat]++;
    }
  }
  next.events.push({ type: 'settle', defender, pickup, count: cards.length, draws });
  if (!stock.length && (!hands[HUMAN].length || !hands[BOT].length)) {
    next.phase = 'finished';
    next.outcome = !hands[HUMAN].length && !hands[BOT].length
      ? { type: 'draw' }
      : { type: 'loss', loser: hands[HUMAN].length ? HUMAN : BOT };
    return;
  }
  next.attacker = pickup ? attacker : defender;
  next.defender = 1 - next.attacker;
  next.cap = Math.min(6, hands[next.defender].length);
  next.phase = 'open';
}

export function applyAction(state, action) {
  if (!action || action.revision !== state.revision || !legalActions(state, action.actor).some(move => move.type === action.type && move.card === action.card)) {
    return state;
  }
  const { type, card, actor } = action;
  const next = {
    ...state, revision: state.revision + 1, hands: state.hands.map(hand => [...hand]),
    stock: [...state.stock], discard: [...state.discard], table: state.table.map(pair => ({ ...pair })),
    events: [{ type, actor, ...(card ? { card } : {}) }]
  };
  if (card) next.hands[actor].splice(next.hands[actor].indexOf(card), 1);
  switch (type) {
    case 'attack':
    case 'throw':
      next.table.push({ attack: card, cover: null });
      if (state.phase !== 'pickupThrow') next.phase = 'defend';
      break;
    case 'cover':
      next.table.at(-1).cover = card;
      next.phase = 'extend';
      break;
    case 'take':
      next.phase = 'pickupThrow';
      break;
    case 'done':
      settle(next, state.phase === 'pickupThrow');
      return next;
  }
  if ((next.phase === 'extend' || next.phase === 'pickupThrow') && !throwCards(next).length) {
    settle(next, next.phase === 'pickupThrow');
  }
  return next;
}

export function viewFor(state, playerId) {
  return {
    hand: [...state.hands[playerId]], handCounts: state.hands.map(hand => hand.length),
    stockCount: state.stock.length, faceUp: state.stock.length ? state.faceUp : null, trump: state.trump,
    discardCount: state.discard.length, table: state.table.map(pair => ({ ...pair })),
    attacker: state.attacker, defender: state.defender, cap: state.cap, phase: state.phase,
    actor: actorOf(state), revision: state.revision, actions: legalActions(state, playerId),
    outcome: state.outcome && { ...state.outcome },
    events: state.events.map(event => ({ ...event, ...(event.draws ? { draws: [...event.draws] } : {}) }))
  };
}
