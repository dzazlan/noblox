# Sky Islands – aircraft fleet checklist

Every aircraft is an original design built from custom meshes in `src/flight/craft/`. They use indexed BufferGeometry with UVs and smooth normals:
- elliptical/superellipse cross-section lofts
- NACA airfoil wing lofts
- surfaces of revolution
- conformal glass decals

Every model also has baked AO, physically based materials, sky reflections and painted original liveries.
There are no placeholder models left (the old primitive-built aircraft code was deleted).

| Aircraft | Real-world class / proportions | Model file | Status |
|---|---|---|---|
| Island Twinjet | A320-class: 37.6 m long, 35.8 m span, sharklets, CFM-class fans | twinjet.js | ✅ done, 5-view QC |
| Cloud Jumbo | 747-400-class: 70.7 m, 64.4 m span, hump, 4 engines, 4 bogies | jumbo.js | ✅ done, 5-view QC |
| Cargo Lifter | C-130-class: 29.8 m, 40.4 m high wing, 4 turboprops, ramp tail, sponsons | cargo.js | ✅ done, 5-view QC |
| Swift Jet Trainer | Hawk-class: 12 m, tandem canopy, side intakes, anhedral tail | military.js | ✅ done, 5-view QC |
| Delta Arrow | Mirage 2000-class: 14.4 m, 58° delta, elevons, shock-cone intakes, afterburner | military.js | ✅ done, 5-view QC |
| Sky Trainer | 172-class: 8.3 m, 11 m strut-braced high wing, fixed gear with pants | light.js | ✅ done, 5-view QC |
| Float Hopper | Twin Otter-class on floats: 15.8 m, 19.8 m wing, twin turboprops | light.js | ✅ done, 5-view QC |
| Loop Biplane | Pitts S-2-class: 5.7 m, staggered wings, N-struts, wires, taildragger | biplane.js | ✅ done, 5-view QC |
| Rescue Heli | H145-class: 4-blade rotor, ducted tail fan, skids | heli.js | ✅ done, 5-view QC |

Moving parts driven by the game:
- gear extends and retracts over 3.5 s, with doors
- fans and props spin with throttle
- ailerons, elevons, elevators, rudder, flaps and ground spoilers follow the controls
- nav, strobe and beacon lights
- rolling wheels
- afterburner flame
- the biplane rests tail-down

Every aircraft also has its own cockpit eye point.

Adding a new aircraft:
1. Write a builder in `src/flight/craft/` and register its `shape` in `craft/index.js`.
2. Check it with `tools/craft.html?id=<aircraft id>`, which renders front, side, top, rear and perspective views.
3. Add it to this table.
