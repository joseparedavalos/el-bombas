# 💣 El Bombas

Arcade 3D de acción táctica para el navegador: planta bombas adhesivas, apílalas sobre los robots y detónalas en
cadena en el momento justo. Funciona en móvil (vertical y horizontal) y en PC. Hecho con Vite, TypeScript y Three.js,
sin un solo archivo de imagen, modelo o sonido externo.

## Jugar en local

Necesitas [Node.js](https://nodejs.org) 22.12 o superior.

```bash
npm install
npm run dev
```

Abre la dirección `Local` en el PC. Para probarlo en el **móvil**, conéctalo a la misma Wi-Fi y abre la dirección
`Network` que muestra la terminal.

`npm run build` genera la versión final en `dist/` y `npm run preview` la sirve.

## Publicar en GitHub Pages

1. En GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions** (solo la primera vez).
2. Sube los cambios a `main`. El workflow *Desplegar en GitHub Pages* compila y publica solo; también se puede lanzar a
   mano desde la pestaña **Actions**.
3. Abre `https://<usuario>.github.io/el-bombas/` en el móvil.

## Controles

| | Móvil | PC |
|---|---|---|
| Mover | Pulgar izquierdo | `WASD` o flechas |
| Apuntar | Arrastra con el derecho | Ratón |
| Lanzar bomba | Suelta el dedo, o toca **PLANTAR** | Clic izquierdo |
| Detonar todas | **DETONAR** | Clic derecho o `E` |
| Dash | **DASH** | `Espacio` o `Shift` |
| Pausa / silencio | Botones de arriba | `P` / `M` |

## Consejos

- El anillo del suelo marca el alcance exacto: cian recién plantada, ámbar armada, **rojo a punto de estallar**.
- Dos o más bombas en el mismo robot provocan **¡SOBRECARGA!** y mucho más daño.
- Si un anillo alcanza otra bomba, estalla en cadena, y cada eslabón pega más fuerte.
- El escudo del Blindado aguanta de frente: pégale la bomba, atácalo por detrás o usa una cadena.
- Un Kamikaze destruido cerca de otros robots es una bomba gratis.
- El dash atraviesa explosiones, incluidas las tuyas.

## En el móvil

- **Sin sonido en iPhone:** quita el modo silencio (interruptor lateral o centro de control); también calla a las webs.
- **Pantalla completa:** Compartir → *Añadir a pantalla de inicio* (iPhone), o el botón *Pantalla* del menú (Android).
- **Batería baja en iPhone:** el modo de bajo consumo limita el juego a 30 FPS.

La arquitectura y las notas para seguir desarrollando están en [`CLAUDE.md`](CLAUDE.md).
