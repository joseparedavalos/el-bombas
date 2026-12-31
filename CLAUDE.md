# El Bombas

Arcade 3D de acción táctica para navegador (móvil primero, también PC). Vite + TypeScript + Three.js.
**Cero assets externos**: geometría, texturas, shaders, música y sonidos se generan por código.

## Comandos

```bash
npm install
npm run dev        # http://localhost:5173, y también en la red local para probar en el móvil
npm run typecheck
npm run build      # tsc --noEmit + vite build → dist/
npm run preview    # sirve dist/
```

Antes de dar algo por hecho: `npm run build` limpio y una partida en vertical, en horizontal y con ratón.
Un push a `main` despliega en GitHub Pages (`.github/workflows/deploy.yml`). `base: './'` es obligatorio.

## Arquitectura

```
input/ ──Intent──▶ game/World.step(dt) ──eventos──▶ world.bus ──▶ gfx/Effects · audio/Sfx · ScoreSystem · ui/UI
                        │
                        └─ World.draw(DrawList) ──▶ gfx/Stage ──▶ gfx/PostFX
```

- **`game/`** `Game` une todo y lleva las fases (`menu · play · pause · dying · over`) y el bucle; `World` es la
  simulación; `config.ts` tiene **todos los números de balance**; `events.ts`, el catálogo de eventos;
  `TimeFlow`, el hit-stop y la cámara lenta; `ArenaGrid`, las celdas y colisiones.
- **`entities/`** Jugador, bomba, power-ups y `robots/` (`Robot` base → `Drone Tank Sniper Kamikaze`; `Boss` →
  `Colossus Hydra Mothership`).
- **`systems/`** Las reglas: `BombSystem` (vuelo, adhesión, cadenas, sobrecarga), `AimSystem`, `WaveSystem`,
  `RobotSystem`, `HazardSystem` (ataques de área), `ProjectileSystem`, `CrateSystem`, `PowerUpSystem`,
  `ScoreSystem`, `NavField` (rutas).
- **`gfx/`** `Stage` (renderer, luces, calidad), `CameraRig`, `PostFX` (bloom propio), `Kit` (modelador por piezas),
  `batches`/`DrawList` (dibujo instanciado en modo inmediato), `Particles` (GPU), `Effects`, `quality`, `warmup`.
- **`audio/`** `AudioEngine` (grafo y síntesis), `Sfx` (un sonido por evento), `Music` (capas según la acción).
- **`input/`** `InputManager` une `TouchControls` y `DesktopControls` en un `Intent`; `Autopilot` juega la demo del menú.
- **`ui/`** DOM + `styles.css`: `UI` (pantallas), `Hud`, `Banner`, `FloatingTexts`, `Coach` (consejos), `guide`, `icons`.

## Reglas del código

- La simulación **no conoce** cámara, audio ni interfaz: emite un evento y los demás se suscriben.
- Unidades: metros y segundos. Rumbo 0 = +Z (hacia la cámara); dirección = `(sin h, cos h)`.
- El anillo dibujado y el radio de daño son **el mismo valor** (`bomb.blastRadius`). Que siga siendo así.
- Todo ataque enemigo se anuncia antes de golpear (`HazardSystem` o láser de aviso).
- En pausa no se redibuja. Si algo vacía el lienzo (giro, contexto WebGL perdido), marca `stage.stale`.
- Rendimiento: nada de crear luces, materiales o geometrías en plena partida. Se reutilizan modelos, y lo que deba
  dibujarse muchas veces va a un lote de `DrawList`. Si algo nuevo trae shader propio, añádelo a `warmup.ts`.
- Referencia: 30–90 llamadas de dibujo, menos de 270 mil triángulos con sombras, pixel ratio ≤ 2.
- Comentarios y textos en español; identificadores en inglés. Los textos del jugador, siempre en español.

## Controles

| | Móvil | PC |
|---|---|---|
| Mover | Joystick izquierdo flotante | `WASD` / flechas |
| Apuntar | Arrastrar a la derecha o desde PLANTAR | Ratón |
| Lanzar | Soltar tras apuntar, o tocar **PLANTAR** (apunta sola) | Clic izquierdo |
| Detonar | **DETONAR [n]** | Clic derecho / `E` |
| Dash | **DASH** | `Espacio` / `Shift` |
| Pausa · silencio | Botones | `P` o `Esc` · `M` |

Cada dedo se sigue por su `pointerId`. En la capa táctil solo `.zone` y `.pad` capturan toques: que nada las tape.

## Dónde tocar

- **Balance**: `game/config.ts`. **Oleadas**: `SCRIPT`, `BOSSES` y `budget()` en `systems/WaveSystem.ts`.
- **Robot nuevo**: `RobotKind` y `ROBOTS` en `config.ts` → clase en `entities/robots/` → modelo en
  `gfx/models/robots.ts` → alta en `RobotSystem` (`MINIONS`), `WaveSystem` (`LETTER`, `COST`) y `Autopilot` (`SAFE`).
- **Power-up nuevo**: `POWERS` en `entities/PowerUp.ts` → `Player.apply` → pesos en `PowerUpSystem.choose`.
  TypeScript señala el resto de tablas que hay que completar.
- **Calidad gráfica**: `TIERS` en `gfx/quality.ts`. El juego baja de nivel solo si no llega a 60 FPS.

## Depuración

| URL | Efecto |
|---|---|
| `?debug` | FPS, llamadas de dibujo, nivel de calidad y `window.__EB` (el `Game`) |
| `?debug&wave=6` | Empieza en esa oleada (3 Coloso, 6 Hidra, 9 Nodriza) |
| `?debug&auto` | El autopiloto juega la partida: ideal para pruebas largas |
| `?q=baja` | Fuerza la calidad: `ultra`, `alta`, `media` o `baja` |

`World` funciona sin lienzo: se puede crear, avanzar con `step()` y comprobar reglas con números.
`localStorage` usa el prefijo `elbombas.` (récord, opciones, calidad aprendida, consejos vistos).
