# El Bombas

Arcade 3D de acción táctica para navegador (móvil primero, también PC). Vite + TypeScript + Three.js.
**Cero assets externos**: geometría, texturas, shaders, música y sonidos se generan por código.

La partida recorre seis distritos suspendidos sobre una ciudad. Cada oleada se libra en uno; al superarla se tienden
puentes y una guía lleva al siguiente. No hay paredes: el borde es un abismo por el que las explosiones tiran robots.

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
  simulación; `config.ts` tiene **todos los números de balance**; `level.ts`, **el mapa dibujado con texto**;
  `MapGrid`, sus celdas, colisiones y vacío; `events.ts`, el catálogo de eventos; `TimeFlow`, el hit-stop y la cámara lenta.
- **`entities/`** Jugador, bomba, power-ups y `robots/` (`Robot` base → `Drone Kamikaze Sniper Tank Hound Spider Cyborg
  Medic Ghost Turret`; `Boss` → `Colossus Hydra Mothership`).
- **`systems/`** Las reglas: `BombSystem` (vuelo, adhesión, cadenas, sobrecarga), `AimSystem`, `SectorSystem` (distrito
  en juego, puentes y guía), `WaveSystem`, `RobotSystem`, `HazardSystem` (ataques de área), `MineSystem`,
  `ProjectileSystem`, `CrateSystem`, `PowerUpSystem`, `ScoreSystem`, `NavField` (rutas).
- **`gfx/`** `Stage` (renderer, luces, calidad), `CameraRig`, `PostFX` (bloom propio), `Kit` (modelador por piezas),
  `batches`/`DrawList` (dibujo instanciado en modo inmediato), `Particles` (GPU), `Effects`, `quality`, `warmup`.
  `models/` son los personajes; `scenery/`, todo lo que no se mueve: `Floor`, `Decals`, `Signs`, `Liquids`, `Bridges`,
  `City` (la ciudad del fondo), `props`, `decor` y `mood` (luz y bruma de cada distrito).
- **`audio/`** `AudioEngine` (grafo y síntesis), `Sfx` (un sonido por evento), `Music` (capas según la acción y acento
  según el distrito).
- **`input/`** `InputManager` une `TouchControls` y `DesktopControls` en un `Intent`; `Autopilot` juega la demo del menú.
- **`ui/`** DOM + `styles.css`: `UI` (pantallas), `Hud`, `Minimap`, `Banner`, `Intro` (ficha de robot nuevo),
  `FloatingTexts`, `Coach` (consejos), `guide`, `icons`.

## Reglas del código

- La simulación **no conoce** cámara, audio ni interfaz: emite un evento y los demás se suscriben.
- Unidades: metros y segundos. Rumbo 0 = +Z (hacia la cámara); dirección = `(sin h, cos h)`.
- El anillo dibujado y el radio de daño son **el mismo valor** (`bomb.blastRadius`). Que siga siendo así.
- Todo ataque enemigo se anuncia antes de golpear (`HazardSystem` o láser de aviso).
- Una celda `Void` no tiene suelo: nadie camina por ella y las bombas no se quedan. El dash salta canales de dos celdas;
  un robot empujado por una explosión sí cae. Para colocar algo usa `grid.ground()` o `sectors.spot()`, nunca a ciegas.
- En pausa no se redibuja. Si algo vacía el lienzo (giro, contexto WebGL perdido), marca `stage.stale`.
- Rendimiento: nada de crear luces, materiales o geometrías en plena partida. Se reutilizan modelos, y lo que deba
  dibujarse muchas veces va a un lote de `DrawList`. Si algo nuevo trae shader propio, añádelo a `warmup.ts`.
- Las sombras se dibujan con siluetas simples cosidas a cada modelo (`models/shades.ts`, `scenery/shades.ts`).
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
- **Mapa**: `game/level.ts`. Un carácter por celda de 1,5 m; la leyenda está al principio del archivo. Al cambiar un
  plano, suelo, bordes, sombras, minimapa y rutas se rehacen solos; los puentes se definen en `BRIDGE_PLANS`.
- **Distrito nuevo**: `SectorId`, su plano, sus puentes y su sitio en `CIRCUIT` (`level.ts`). TypeScript señala las tablas
  por distrito que faltan: suelo, luz, decorado, rótulos, robots locales, música y subtítulo.
- **Robot nuevo**: `RobotKind` y `ROBOTS` en `config.ts` → clase en `entities/robots/` → modelo en `gfx/models/`
  (`robots.ts` o `cyber.ts`) y silueta en `shades.ts` → alta en `RobotSystem` (`MINIONS`), `WaveSystem` (`LETTER`, `COST`),
  `Autopilot` (`SAFE`) e `Intro` (`WHO`).
- **Power-up nuevo**: `POWERS` en `entities/PowerUp.ts` → `Player.apply` → pesos en `PowerUpSystem.choose`.
  TypeScript señala el resto de tablas que hay que completar.
- **Calidad gráfica**: `TIERS` en `gfx/quality.ts`. El juego baja de nivel solo si no llega a 60 FPS.

## Depuración

| URL | Efecto |
|---|---|
| `?debug` | FPS, llamadas de dibujo, nivel de calidad y `window.__EB` (el `Game`) |
| `?debug&wave=6` | Empieza en esa oleada, con su distrito y sus puentes (3 Coloso, 6 Hidra, 9 Nodriza) |
| `?debug&auto` | El autopiloto juega la partida: ideal para pruebas largas |
| `?q=baja` | Fuerza la calidad: `ultra`, `alta`, `media` o `baja` |

`World` funciona sin lienzo: se puede crear, avanzar con `step()` y comprobar reglas con números.
`localStorage` usa el prefijo `elbombas.` (récord, opciones, calidad aprendida, consejos vistos).
