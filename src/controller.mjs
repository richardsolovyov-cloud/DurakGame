import { BOT, HUMAN, actorOf, applyAction, createGame, viewFor } from './engine.mjs';
import { chooseMove } from './bot.mjs';

export function createController({ render, makeGame = createGame, schedule = setTimeout, cancel = clearTimeout, delay = 540 }) {
  let state, timer = null, generation = 0;

  function update() {
    render(viewFor(state, HUMAN));
    if (actorOf(state) !== BOT) return;
    const token = generation, revision = state.revision;
    timer = schedule(() => {
      if (generation !== token || state.revision !== revision || actorOf(state) !== BOT) return;
      timer = null;
      commit(chooseMove(viewFor(state, BOT)));
    }, delay);
  }

  function commit(move) {
    const next = applyAction(state, move);
    if (next === state) return false;
    state = next;
    update();
    return true;
  }

  return {
    start() {
      generation++;
      if (timer !== null) cancel(timer);
      timer = null;
      state = makeGame({ revision: state ? state.revision + 1 : 0 });
      update();
    },
    play(move) { return move?.actor === HUMAN && commit(move); },
    dispose() {
      generation++;
      if (timer !== null) cancel(timer);
      timer = null;
    }
  };
}
