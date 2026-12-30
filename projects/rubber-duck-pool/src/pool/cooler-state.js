export function createCoolerState(count) {
  const states = Array(count).fill(false);
  let locked = null;   // the one with the player's things on its lid (lid.js): shut, and it stays shut
  return {
    get open() { return states.slice(); },
    isOpen(index) { return states[index] === true; },
    get locked() { return locked; },
    lock(index) { locked = index; if (index !== null) states[index] = false; },
    toggle(index) {
      if (!Number.isInteger(index) || index < 0 || index >= count || index === locked) return false;
      states[index] = !states[index];
      return states[index];
    },
    reset() { states.fill(false); },
  };
}
