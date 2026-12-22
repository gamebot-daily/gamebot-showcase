# GHOSTLINE 3D CC0 character assets

All source models below are released under CC0 1.0 Universal (Public Domain Dedication):
https://creativecommons.org/publicdomain/zero/1.0/

| Output file | Source model | Author | Source page | License |
|---|---|---|---|---|
| runner.glb | Sci-fi Soldiers (FederalSoldier skin, Head3, hands) | Irondust | https://opengameart.org/content/sci-fi-soldier | CC0 |
| echo.glb | Same mesh as runner.glb (copy) | Irondust | https://opengameart.org/content/sci-fi-soldier | CC0 |
| guard.glb | Sci-fi Soldiers (Military skin, Head3, cannon arm) | Irondust | https://opengameart.org/content/sci-fi-soldier | CC0 |
| enforcer.glb | Sci-fi Soldiers (Evil skin, Head3, cannon arm), scaled up and widened | Irondust | https://opengameart.org/content/sci-fi-soldier | CC0 |
| wire_cutter.glb | SWAT (from Quaternius Ultimate Modular Men Pack), downloaded via Poly Pizza | Quaternius | https://poly.pizza/m/Btfn3G5Xv4 | CC0 (Public Domain) |
| archon_boss.glb | Mech Character Model (rigged, 15,434 tris) | Colorado Stark | https://opengameart.org/content/mech-character-model | CC0 |

## Changes made
- Converted/exported to .glb, scaled to target heights, feet placed at y = 0, upright +Y, facing -Z (glTF convention).
- Recolored materials: runner/echo dark tactical with cyan emission accent; guard/enforcer dark gunmetal with crimson accent; wire_cutter dark with emerald visor/accent; archon_boss dark gunmetal with crimson accent.
- archon_boss: uniform scale applied through a parent root node so the skin stays intact.

## Notes
- The soldier rigs (runner, echo, guard, enforcer) ship with no animation clips.
- wire_cutter.glb keeps 24 Quaternius animation clips; archon_boss.glb keeps 1 clip.
- Blender shows an Icosphere bone-shape helper when importing these files; it is not part of the .glb data.
