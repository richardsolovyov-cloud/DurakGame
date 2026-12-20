import { BOT, HUMAN, SUITS, cardLabel, rankOf, rankText, suitOf } from './engine.mjs';
import { createController } from './controller.mjs';
import { createTable } from './table3d.mjs';

const $ = id => document.getElementById(id);
const table = $('table'), tableCards = $('table-cards'), hand = $('hand'), rules = $('rules');
const take = $('take'), done = $('done'), replay = $('replay');
const buttons = { take, done };
let table3d = null;

function fallback() {
  table.dataset.mode = 'dom';
  tableCards.classList.remove('sr-only');
  table3d = null;
}

fallback();
try {
  table.dataset.mode = '3d';
  table3d = createTable($('canvas'), fallback);
  tableCards.classList.add('sr-only');
} catch { fallback(); }

const nameOf = seat => seat === HUMAN ? 'You' : 'Computer';
const count = n => n + (n === 1 ? ' card' : ' cards');
const actionName = { attack: 'Attack with', cover: 'Cover with', throw: 'Throw in' };
const rankTitle = rank => ({ 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' }[rank] ?? String(rank));
function spokenCard(id) { return rankTitle(rankOf(id)) + ' of ' + SUITS[suitOf(id)][1]; }
function setText(node, value) { if (node.textContent !== value) node.textContent = value; }
function span(className, text) {
  const node = document.createElement('span');
  node.className = className; node.textContent = text;
  node.setAttribute('aria-hidden', 'true');
  return node;
}
function cardNode(id, isButton, move, prefix = '') {
  const suit = suitOf(id), rank = rankText(rankOf(id));
  const node = document.createElement(isButton ? 'button' : 'span');
  node.className = isButton ? 'card' : 'card mini';
  node.dataset.red = String(suit === 'D' || suit === 'H');
  node.dataset.card = id;
  if (isButton) {
    node.type = 'button'; node.disabled = !move;
    if (move) { node.title = actionName[move.type] + ' ' + cardLabel(id); node.onclick = () => controller.play(move); }
  } else node.setAttribute('role', 'img');
  node.setAttribute('aria-label', (move ? actionName[move.type] + ' ' : prefix) + spokenCard(id));
  node.append(span('card-corner', rank), span('card-suit', SUITS[suit][0]), span('card-corner card-bottom', rank));
  if (isButton && move) node.append(span('move-dot', '✓'));
  return node;
}

function renderTable(view) {
  const text = document.createElement('p');
  text.className = 'sr-only';
  text.textContent = 'Discard pile: ' + count(view.discardCount) + (view.faceUp ? '. Exposed trump: ' + spokenCard(view.faceUp) + '.' : '.');
  if (!view.table.length) {
    const empty = document.createElement('p'); empty.textContent = 'The table is clear.';
    tableCards.replaceChildren(text, empty);
  } else {
    const pairs = document.createElement('ul'); pairs.className = 'table-pairs';
    view.table.forEach(({ attack, cover }) => {
      const li = document.createElement('li'); li.className = 'pair';
      li.append(cardNode(attack, false, null, 'Attack: '));
      if (cover) {
        const covered = cardNode(cover, false, null, 'Covered by ');
        covered.classList.add('cover-card'); li.append(covered);
      } else {
        const uncovered = document.createElement('span'); uncovered.className = 'sr-only';
        uncovered.textContent = 'Uncovered'; li.append(uncovered);
      }
      pairs.append(li);
    });
    tableCards.replaceChildren(text, pairs);
  }
  table3d?.render(view);
}

function announcement(view) {
  const [event, settle] = view.events;
  const subject = nameOf(event.actor);
  if (event.type === 'deal') return event.lowest
    ? subject + ' held' + ' the lowest dealt trump: ' + spokenCard(event.lowest) + '.'
    : 'No trump was dealt; computer opens.';
  const verbs = { attack: 'played', cover: 'covered with', throw: 'threw in' };
  const action = event.card ? subject + ' ' + verbs[event.type] + ' ' + spokenCard(event.card) + '.' : '';
  if (settle) {
    const result = settle.pickup ? nameOf(settle.defender) + ' picked up ' + count(settle.count) + '.' : 'Attack beaten; table discarded.';
    return [action, result].filter(Boolean).join(' ');
  }
  if (event.type === 'take') return subject + ' chose to take.';
  return action;
}

function statusFor(view) {
  if (view.outcome?.type === 'draw') return ['Draw', 'Both hands are empty. Neither player is the Durak.'];
  if (view.outcome?.loser === HUMAN) return ['You are the Durak', 'The computer ran out of cards first.'];
  if (view.outcome?.loser === BOT) return ['Computer is the Durak', 'You got rid of all your cards.'];
  const prompts = {
    open: ['Your attack', 'Choose any card to open the attack.', 'Computer is attacking'],
    defend: ['Your defense', 'Choose a card that beats the attack, or take the table.', 'Computer is defending'],
    extend: ['Throw in or finish', 'Play a matching rank or end the attack.', 'Computer may throw in'],
    pickupThrow: ['Add cards before pickup', 'Play a matching rank or let the computer take the table.', 'Computer may add cards before pickup']
  };
  const [title, prompt, botTitle] = prompts[view.phase];
  const event = announcement(view);
  return view.actor === HUMAN ? [title, [prompt, event].filter(Boolean).join(' ')] : [botTitle, event || 'Wait for its move.'];
}

function render(view) {
  const focused = document.activeElement;
  const moveFocus = hand.contains(focused) || focused === take || focused === done || focused === replay;
  const previousCard = focused?.dataset.card;
  for (const [seat, id] of [[BOT, 'opponent-role'], [HUMAN, 'player-role']]) {
    const node = $(id);
    setText(node, view.phase === 'finished' ? 'Match complete' : view.attacker === seat ? 'Attacker' : 'Defender');
    node.dataset.active = String(view.actor === seat);
  }
  setText($('opponent-count'), count(view.handCounts[BOT]));
  setText($('hand-count'), count(view.handCounts[HUMAN]));
  setText($('trump'), SUITS[view.trump].join(' '));
  setText($('stock'), String(view.stockCount));
  const [title, detail] = statusFor(view);
  setText($('status-title'), title);
  setText($('status-detail'), detail);

  renderTable(view);
  const moves = new Map(view.actions.filter(move => move.card).map(move => [move.card, move]));
  const cards = [...view.hand].sort((a, b) => Number(suitOf(a) === view.trump) - Number(suitOf(b) === view.trump)
    || suitOf(a).localeCompare(suitOf(b)) || rankOf(a) - rankOf(b));
  hand.replaceChildren(...cards.map(id => cardNode(id, true, moves.get(id))));
  if (!cards.length) {
    const empty = document.createElement('p'); empty.textContent = 'No cards in hand.'; hand.append(empty);
  }
  for (const [type, button] of Object.entries(buttons)) {
    const move = view.actions.find(action => action.type === type);
    button.hidden = !move; button.onclick = move ? () => controller.play(move) : null;
  }
  replay.hidden = !view.outcome;
  document.documentElement.dataset.game = JSON.stringify({
    revision: view.revision, phase: view.phase, actor: view.actor, outcome: view.outcome,
    stock: view.stockCount, actions: view.actions.map(({ type, card }) => ({ type, card }))
  });
  if (moveFocus && !rules.open) {
    if (focused === take && !take.hidden || focused === done && !done.hidden || focused === replay && !replay.hidden) return;
    const next = [...hand.querySelectorAll('button:not(:disabled)')];
    (next.find(node => node.dataset.card === previousCard) ?? next[0] ?? (!take.hidden ? take : !done.hidden ? done : !replay.hidden ? replay : hand)).focus({ preventScroll: true });
  }
}

const controller = createController({ render });
$('new-game').onclick = () => controller.start();
replay.onclick = () => controller.start();
$('open-rules').onclick = () => rules.showModal();
window.addEventListener('pagehide', event => { if (!event.persisted) { controller.dispose(); table3d?.dispose(); } });
controller.start();
