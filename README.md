# 💣 El Bombas

Arcade 3D de acción táctica para el navegador: planta bombas adhesivas, apílalas sobre los robots y detónalas en
cadena en el momento justo: en una ciudad suspendida sobre el abismo, en una estación en órbita y en un barrio de neón
bajo la lluvia. Funciona en móvil (vertical y horizontal) y en PC. Hecho con Vite, TypeScript y Three.js, sin un solo
archivo de imagen, modelo o sonido externo.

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

## Los niveles

Al superar una oleada se tienden puentes hacia el siguiente distrito; sigue las flechas del suelo o el minimapa.

1. **Ciudad** (9 oleadas): Plaza Central, Avenida Neón, Helipuerto, Fundición, Muelles de Carga y Jardín Sintético.
   Cuando caiga la Nodriza, vuelve al Helipuerto y sube a la nave.
2. **Estación orbital** (6 oleadas): Hangar 7, Línea de Montaje (con cintas que arrastran), Campo Solar (con lluvia de
   meteoros), Criolab y el Núcleo del Reactor, donde espera el Leviatán. Cuando caiga, corre a la cápsula de escape.
3. **Barrio Cero** (6 oleadas): la megaciudad que fabricó a los robots, de noche y lloviendo. Mercado Nocturno (con
   charcos que conducen la corriente), Andén Cero (con trenes que arrollan a cualquiera), Club Voltaje (donde la pista da
   calambre al ritmo de la música), Azoteas (con tormenta eléctrica) y La Cima, desde donde manda el Shogun.

En el menú puedes elegir en cuál empezar; si no es en la ciudad, llevas unas cuantas mejoras puestas. Al vencer al Shogun
la partida está ganada, y puedes seguir en una segunda vuelta más dura.

## Los robots

| Robot | Qué hace | Cómo tratarlo |
|---|---|---|
| Dron | Frágil, ataca en grupo | Una bomba en medio del enjambre |
| Kamikaze | Corre hacia ti y estalla | Hazlo estallar entre los suyos |
| Cibersabueso | Se agacha y salta | Sal de la línea marcada en el suelo |
| Cíborg | Dispara ráfagas y esquiva bombas | Lánzale dos seguidas |
| Araña | Siembra minas de proximidad | Detónalas con tus bombas, cerca de ella |
| Blindado | Lento, con escudo frontal | Por la espalda, o en cadena |
| Espectro | Se camufla y ataca de cerca | Cualquier explosión lo delata |
| Francotirador | Apunta con láser desde lejos | Muévete cuando el láser quede fijo |
| Centinela | Torreta con un rayo que barre | Cúbrete o atraviésalo con el dash |
| Reparador | Cura a los demás | A por él primero |

Los que esperan en la estación:

| Robot | Qué hace | Cómo tratarlo |
|---|---|---|
| Divisor | Embiste rodando y se parte en dos al caer | Remátalo en cadena o con sobrecarga |
| Demoledor | Lanza cargas de demolición | Haz estallar sus cargas a su lado |
| Taladro | Excava y sale bajo tus pies | Una explosión encima lo saca, aturdido |
| Tesla | Van en pareja, con un arco eléctrico entre ambos | Las cajas cortan el arco; si cae uno, el otro se queda sin corriente |
| Égida | Su cúpula para tus bombas y protege a los suyos | Entra en ella y lanza desde dentro |
| Imán | Atrae las bombas que lanzas, y también a ti | Aprovecha: apila varias y detona |

Y los del barrio:

| Robot | Qué hace | Cómo tratarlo |
|---|---|---|
| Ronin | Devuelve de un tajo la bomba que le lanzas | Lánzale dos seguidas: solo para la primera |
| Parásito | Salta, se te agarra y te va quitando vida | Sacúdetelo con el dash |
| Motorista | Pasa a toda velocidad y deja una estela que quema | Ponle las bombas delante |
| Hacker | Se apodera de tus bombas y las vuelve contra ti | Detónalas antes, o acaba con él para recuperarlas |
| Espejismo | Se rodea de copias que también disparan | Solo el de verdad tiene sombra |
| Vigía | Te busca con un foco y pide fuego sobre ti | No te pares bajo la luz |

### Jefes

| Oleada | Jefe | Cómo vencerlo |
|---|---|---|
| 1-3 | Coloso | Haz que embista contra un muro: queda aturdido |
| 1-6 | Hidra | No te quedes quieto; pégale bombas cuando se pare a disparar |
| 1-9 | Nodriza | Encadena sus enjambres y acércate a pegarle bombas |
| 2-3 | Titán | Rompe su cúpula, o haz que se estampe |
| 2-6 | **Leviatán** | Revienta sus vértebras y, cuando la cabeza quede al descubierto, a por ella |
| 3-3 | Convoy | Un tren armado: deja bombas en la vía, que por debajo no lleva blindaje |
| 3-6 | **Shogun** | Rómpele las dos manos; entonces caerá la máscara, y ahí va todo lo que tengas |

## Consejos

- El anillo del suelo marca el alcance exacto: cian recién plantada, ámbar armada, **rojo a punto de estallar**.
- Dos o más bombas en el mismo robot provocan **¡SOBRECARGA!** y mucho más daño.
- Si un anillo alcanza otra bomba, estalla en cadena, y cada eslabón pega más fuerte.
- El escudo del Blindado aguanta de frente: pégale la bomba, atácalo por detrás o usa una cadena.
- Un Kamikaze destruido cerca de otros robots es una bomba gratis.
- El dash atraviesa explosiones, incluidas las tuyas, y salta los canales de lava, agua y plasma.
- Una explosión cerca del borde tira al vacío a casi cualquier robot, por mucha vida que le quede.
- En Barrio Cero, el agua, los trenes, la pista y los rayos no distinguen: atrae a los robots y que trabajen para ti.

## En el móvil

- **Sin sonido en iPhone:** quita el modo silencio (interruptor lateral o centro de control); también calla a las webs.
- **Pantalla completa:** Compartir → *Añadir a pantalla de inicio* (iPhone), o el botón *Pantalla* del menú (Android).
- **Batería baja en iPhone:** el modo de bajo consumo limita el juego a 30 FPS.

La arquitectura y las notas para seguir desarrollando están en [`CLAUDE.md`](CLAUDE.md).
