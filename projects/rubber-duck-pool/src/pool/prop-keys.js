// The clickable props for a keyboard and a screen reader: a button for the radio, the hourglass, each cooler and each gift adrift, unseen
// until it has focus (seat-menu.js draws it then), as the seats' "Sit in the ..." buttons (seat-menu.js); the pointer clicks the props themselves.
// Each does what a click on its prop does (index.js handlers) and says what changed.
import { STATIONS } from './radio.js';
import { COOLER_SITES } from './cooler-sites.js';
import { giftOf } from './collectibles.js';
const CSS = `
.pool .prop-keys button:not(:focus), .pool .prop-keys p { position: fixed; width: 1px; height: 1px; padding: 0; margin: -1px; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
`;

export function createPropKeys({ root, world, signal, soundOn = () => true, send = () => '' }) {
  const ui = document.createElement('div');
  ui.className = 'prop-keys';
  ui.innerHTML = `<style>${CSS}</style><p role="status" aria-live="polite"></p>`;
  const said = ui.querySelector('p');
  let here = [], came = false;   // the gifts last seen adrift; whether they are there now
  // label: what the button says now (a cooler clicked in the scene changes it); act: what it does, and what it says after
  const button = (label, act) => {
    const b = document.createElement('button'), name = () => { b.textContent = label(); };
    b.type = 'button'; name();
    b.addEventListener('focus', name, { signal });
    b.addEventListener('click', () => { said.textContent = act(); name(); }, { signal });
    ui.append(b);
    return { b, name };
  };
  button(() => 'Turn the radio dial', () => { const s = world.tuneRadio(); return !s ? 'The radio is off.' : soundOn() ? `The radio plays ${STATIONS[s - 1].name}.` : `The radio is on ${STATIONS[s - 1].name}, but the sound is off.`; });
  button(() => 'Turn the hourglass over', () => (world.turnGlass() ? 'The hourglass turns over.' : 'The hourglass is already turning.'));
  COOLER_SITES.forEach(({ where }, i) => button(
    () => `${world.coolers.isOpen(i) ? 'Close' : 'Open'} the cooler ${where}`,
    () => (world.coolers.locked === i ? `The cooler ${where} has your things on it.` : `The cooler ${where} is ${world.coolers.toggle(i) ? 'open' : 'shut'}.`),
  ));
  const gifts = [0, 1].map((i) => { const g = button(() => (here[i] ? `Send the boat: ${here[i].title}` : ''), () => (here[i] ? send(here[i].id) : 'Nothing is adrift.')); g.b.hidden = true; return g; });
  root.append(ui);
  signal.addEventListener('abort', () => ui.remove());
  return {
    /** The gifts the boat can be sent for, said as they come; a button that has focus stays till it leaves it. */
    frame() {
      const now = world.boat.state === 'moored' ? world.collectibles.adrift.map((c) => giftOf(c.id)).filter(Boolean) : [];
      if (now.length && !came) { here = now; said.textContent = `${here.map((g) => g.title).join(', ')}.`; for (const g of gifts) g.name(); }
      came = now.length > 0;
      gifts.forEach(({ b }, i) => { b.hidden = !(came && here[i]) && b !== document.activeElement; });
    },
  };
}
