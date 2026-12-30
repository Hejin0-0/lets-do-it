import { A } from '@lid/diorama/parts.js';
import { P } from './layout.js';

/** One by each seat (the same index), its things toward the sitter; where: its name in prop-keys.js. */
export const COOLER_SITES = P.SEATS.map(s => ({ at: [s.side[0], s.y, s.side[1]], yaw: s.yaw + Math.PI / 2, scale: 1, where: `by the ${s.label.toLowerCase()}` }));
/** An open lid on its cooler (in the cooler's own units): turned up about the hinge along its back edge. What props.js
 * draws and what solids.js clicks and lands on. */
export const LID_OPEN = A.mul(A.t(0, .18, -.09), A.rx(-Math.PI * .62), A.t(0, -.18, .09));
