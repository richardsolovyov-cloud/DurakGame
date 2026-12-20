import { rankOf, suitOf } from './engine.mjs';

export function chooseMove({ actions, trump, stockCount, hand }) {
  const isTrump = id => suitOf(id) === trump;
  const options = actions.filter(move => move.card).sort((a, b) =>
    Number(isTrump(a.card)) - Number(isTrump(b.card)) || rankOf(a.card) - rankOf(b.card) || a.card.localeCompare(b.card));
  if (!options.length) return actions[0] ?? null;
  const best = options[0];
  if (best.type === 'throw' && isTrump(best.card) && (stockCount > 0 || hand.length !== 1)) {
    return actions.find(move => move.type === 'done');
  }
  return best;
}
