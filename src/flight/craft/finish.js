// Sky Islands aircraft – shared finishing: baked AO plus the animation hooks the game drives each frame.
import { bakeAO } from './geom.js';

/** Shared finishing: AO bake, animation hooks the game calls. */
export function finishCraft(g, o) {
  bakeAO(g, o.spheres || []);
  let gearT = 1;
  const ud = g.userData;
  ud.fans = o.fans || []; ud.props = [...(o.props || []), ...ud.fans];
  ud.wheels = (o.legs || []).flatMap(l => l.wheels.map(w => ({ w, r: l.r })));
  ud.lights = o.lights || {};
  ud.flame = o.flame || null;
  ud.gearH = o.gearH;
  ud.fixedGear = !!o.fixedGear;             // wheels / floats / skids that do not retract
  ud.restPitch = o.restPitch || 0;           // taildraggers sit nose-up on the ground
  ud.restPivotZ = o.restPivotZ ?? 0;
  ud.cockpit = o.cockpit || null;            // pilot's eye point for the cockpit camera
  ud.setGear = t => { gearT = t; for (const l of o.legs || []) l.set(t); for (const dr of o.doors || []) dr.set(Math.min(1, t * 1.6)); };
  ud.gearT = () => gearT;
  const surf = o.surfaces || [];
  ud.setControls = (c) => {
    const flapA = [0, 0.26, 0.5][c.flaps | 0] ?? 0;
    for (const s of surf) {
      if (s.kind === 'flap') s.set(flapA);
      else if (s.kind === 'aileron') s.set(-c.roll * 0.35 * s.side);
      else if (s.kind === 'elevator') s.set(-c.pitch * 0.4);
      else if (s.kind === 'elevon') s.set(Math.max(-0.45, Math.min(0.45, -c.pitch * 0.3 - c.roll * 0.3 * s.side)));
      else if (s.kind === 'rudder') s.set(c.yaw * 0.45);
      else if (s.kind === 'spoiler') s.set(-Math.max(c.spoiler || 0, Math.max(0, c.roll * s.side) * 0.5) * 0.85);
    }
  };
  ud.tick = (t) => {
    const L = ud.lights, strobe = (t % 1.2) < 0.08, beacon = (t % 1.0) < 0.12;
    if (L.strobeL) L.strobeL.visible = L.strobeR.visible = strobe;
    for (const k of ['beaconT', 'beaconB']) if (L[k]) L[k].visible = beacon;
  };
  ud.setGear(1); ud.setControls({ pitch: 0, roll: 0, yaw: 0, flaps: 0 }); ud.tick(0.5);
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.castShadow !== false; o.receiveShadow = true; } });
  return g;
}
