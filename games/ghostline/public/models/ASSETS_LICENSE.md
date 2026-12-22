# GHOSTLINE 3D CC0 character assets

All source models below are released under CC0 1.0 Universal (Public Domain Dedication):
https://creativecommons.org/publicdomain/zero/1.0/

| Output file | Source model | Author | Source page | License |
|---|---|---|---|---|
| fixed_runner.glb | Astronaut (Quaternius Ultimate Modular Men Pack) | Quaternius | https://poly.pizza/m/3hC2i0CTuO | CC0 (Public Domain) |
| fixed_echo.glb | Same mesh as fixed_runner.glb (copy) | Quaternius | https://poly.pizza/m/3hC2i0CTuO | CC0 (Public Domain) |
| fixed_guard.glb | Worker (Quaternius Ultimate Modular Men Pack) | Quaternius | https://poly.pizza/m/Yg2bQZO6Hj | CC0 (Public Domain) |
| fixed_enforcer.glb | King (Quaternius Ultimate Modular Men Pack) | Quaternius | https://poly.pizza/m/I1gTjmuK2m | CC0 (Public Domain) |
| fixed_wire_cutter.glb | SWAT (Quaternius Ultimate Modular Men Pack) | Quaternius | https://poly.pizza/m/Btfn3G5Xv4 | CC0 (Public Domain) |
| fixed_archon_boss.glb | Mech Character Model (rigged, 15,434 tris) | Colorado Stark | https://opengameart.org/content/mech-character-model | CC0 |

## Changes made
- Exported to .glb; at runtime scaled to target heights via `fitModelToGround`, feet placed at y = 0, upright +Y, same facing convention as `fixed_wire_cutter.glb`.
- In-game material boosts (albedo/emissive accents) for readability; echo uses violet translucent treatment.
- archon_boss: uniform scale applied through a parent root node so the skin stays intact.

## Notes
- Runner, echo, guard, enforcer, and wire_cutter share the Quaternius modular rig (62 joints) with **24 animation clips** each (`CharacterArmature|Idle`, `|Run`, `|HitRecieve`, `|Death`, etc.).
- archon_boss.glb keeps 1 animation clip.
- Blender may show an Icosphere bone-shape helper when importing these files; it is not part of the .glb data.