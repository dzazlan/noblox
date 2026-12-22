// Sky Islands aircraft – one builder per aircraft type. Every model is an original design built from custom
// meshes (lofts, airfoils, revolves) with real-world proportions for its class.
import { buildTwinjet } from './twinjet.js';
import { buildJumbo } from './jumbo.js';
import { buildCargo } from './cargo.js';
import { buildJetTrainer, buildDelta } from './military.js';
import { buildSkyTrainer, buildFloatHopper } from './light.js';
import { buildBiplane } from './biplane.js';
import { buildHeli } from './heli.js';
export { skyEnvironment } from './look.js';

const BUILDERS = { jet2: buildTwinjet, jet4: buildJumbo, cargo: buildCargo, jettrainer: buildJetTrainer, delta: buildDelta, highwing: buildSkyTrainer, float: buildFloatHopper, biplane: buildBiplane, heli: buildHeli };
export function buildAircraft(ac, liv) {
  const b = BUILDERS[ac.shape];
  if (!b) throw new Error(`No aircraft model for shape "${ac.shape}"`);
  return b(ac, liv);
}
export const FLEET_STATUS = () => Object.keys(BUILDERS);
