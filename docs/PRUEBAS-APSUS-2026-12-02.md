# Pruebas APSUS Cripto — registro, envío de ida y vuelta de 1 dólar, y comisiones

Fecha de medición: **2 de diciembre de 2026, 06:20–06:35 UTC**. Agente: Claude Code, trabajo `t26120206209a11`,
para la oficina `apsus-cripto` (APP-1053). Todo lo de abajo está medido contra producción real
(`vandefi.live`, proyecto Vercel `vandefi`, base Neon `vandefi-prod`) y contra la cadena Polygon.
No se movió dinero, no se cambió ninguna variable y no se tocó ningún dato de clientes.

Lo que pidió Luis el 29-nov: *"empezar a hacer pruebas para registro, y que podamos empezar a hacer pruebas
de enviarnos, así sea de un dólar y de la vuelta, ver comisiones"*.

---

## 1. Conclusión corta

**La prueba de ida y vuelta de 1 dólar no se puede ejecutar hoy.** No por falta de dinero: porque en
producción el movimiento de dinero está apagado con bandera y la creación de wallets nuevas está en pausa.
La propia app ya lo dice en pantalla: *"Envíos y depósitos en Polygon en pausa"*.

Lo que sí quedó medido: **cuánto cuesta realmente la ida y vuelta**, y **qué exactamente hay que encender**.
Y una noticia buena: la red no es el problema. La red cuesta **menos de medio centavo de dólar por envío**.

---

## 2. Qué está apagado en producción (medido en Vercel)

Proyecto `vandefi` (`prj_MNH8QlGsmYd7lcPOnfXbCmjP206P`), despliegue de producción `dpl_BjWv8r2RjB9pRhPGwNRNrKLNbod2`
READY, commit `7e77081`, alias `vandefi.live`.

| Variable | Estado medido | Efecto |
|---|---|---|
| `WALLET_PROVISIONING_ENABLED` | `false` en **production** | No se crean wallets nuevas. Un usuario nuevo se registra y se queda sin wallet. |
| `POLYGON_USDT_MAINNET_ENABLED` | **no existe en production** (solo en preview, y ahí vale `false`) | Envíos y depósitos de USDT apagados. |
| `ALCHEMY_API_KEY` | existe en production, tipo `sensitive` (no se puede leer su valor) | Hay que confirmar que trae valor: si está vacía, aunque se prenda la bandera, `polygonUsdtMoneyEnabled()` sigue devolviendo falso. |
| `POLYGON_RPC_URL` | **no existe** | Es la única alternativa a la llave de Alchemy. |
| `ONRAMPER_API_KEY` / `ONRAMPER_SIGNING_SECRET` | **no existen** | Sin entrada ni salida de moneda local. |
| `LIFI_API_KEY` | **no existe** | Sin cruce entre cadenas. |

La regla que las ata está en `lib/polygon/capabilities.ts`:

```ts
return process.env.POLYGON_USDT_MAINNET_ENABLED === "true" && privateRpc;
```

Comprobación en vivo:

```
$ curl -s https://vandefi.live/api/polygon/availability
{"network":"polygon","chainId":137,"asset":"USDT","sendEnabled":false,"receiveEnabled":false}
```

## 3. Qué hay en la base de producción (solo lectura, Neon `vandefi-prod`)

```
 t                 | n | desde      | hasta
 user_wallets      | 5 | 2026-11-09 | 2026-11-09
 wallet_operations | 0 |            |
 vanlinks          | 4 | 2026-11-09 | 2026-11-09
 fiat_activity     | 0 |            |
```

Las 5 wallets son todas del 9 de noviembre, el día en que se armó. **`wallet_operations` tiene cero filas:
nunca se ha registrado un solo envío.** `fiat_activity` también en cero: nunca ha entrado ni salido moneda local.

Saldos reales en Polygon de esas 5 wallets (consulta directa a la cadena, bloque 98,324,808):

```
  0xeeD9d5...B770  USDT 0.000000 | POL 0.000000 | tx enviadas 0
  0x0768C8...C447  USDT 0.000000 | POL 0.000000 | tx enviadas 0
  0x46e0f4...3250  USDT 0.000000 | POL 0.000000 | tx enviadas 0
  0x7db447...fdcE  USDT 0.000000 | POL 0.000000 | tx enviadas 0
  0xF867F1...B4f9  USDT 0.000000 | POL 0.000000 | tx enviadas 0
  TOTAL: USDT 0.000000 | POL 0.000000
```

Están vacías y ninguna ha firmado nunca una transacción.

## 4. Registro de usuarios

El formulario de `https://vandefi.live/sign-up` carga bien, acepta correo y contraseña y valida la contraseña.
**No pude completar un registro automático**: al enviar, Clerk responde

```
400 /v1/client/sign_ups :: {"errors":[{"code":"captcha_invalid",
  "message":"Error loading CAPTCHA", ...}]}
```

Es el CAPTCHA de Cloudflare (Turnstile) de Clerk rechazando una IP de centro de datos. Se intentó también con
navegador con pantalla y resolviendo el reto a mano, con el mismo resultado.

**Esto no prueba que el registro esté roto para una persona** — una persona desde su celular pasa el reto sin
verlo. Lo que sí queda probado es lo otro: aunque la persona se registre, **hoy no obtiene wallet**, porque
`WALLET_PROVISIONING_ENABLED` está en `false` y `POST /api/wallet/start` responde
*"La creación de nuevas wallets está en pausa"*.

Configuración del registro (Clerk producción, instancia `clerk.vandefi.live`): correo + contraseña con código
de verificación por correo, Google como alternativa, CAPTCHA inteligente activo, y el usuario puede borrar su
propia cuenta.

## 5. Comisiones reales (medidas hoy)

Precios de referencia al momento de medir (Coinbase): **POL = 0.07482 USD**, **USDT = 0.99881 USD**.

### 5.1 La red Polygon — enviar 1 USDT

Medido contra la cadena con la misma fórmula que usa el código de la app (`app/api/send/polygon/prepare/route.ts`):

| Concepto | Valor medido |
|---|---|
| Gas de un `transfer` de 1 USDT | 61,486 |
| Gas con el margen que aplica la app (×1.25 + 1) | 76,858 |
| `eth_gasPrice` | 278.05 gwei |
| `baseFeePerGas` / propina | 246.05 gwei / 32 gwei |
| **Costo probable del envío** | **0.017096 POL = 0.00128 USD** |
| Costo máximo que la app reserva | 0.042741 POL = 0.00320 USD |

### 5.2 La ida y vuelta de 1 dólar, wallet a wallet dentro de la app

Dos envíos (A→B y B→A):

| | Probable | Máximo reservado |
|---|---|---|
| Costo total de red | **0.0026 USD** | 0.0064 USD |
| Sobre 1 dólar | **0.26 %** | 0.64 % |

**Esta prueba sí se puede hacer con 1 dólar.** Es la que recomiendo.

Advertencia de producto: la app **no patrocina el gas** (el código lo dice literal: *"VanDeFi todavía no
patrocina el gas"*). Cada wallet necesita POL propio antes de poder enviar. Un usuario nuevo que solo recibe
USDT **no puede enviarlo**. Para la prueba hay que mandarle POL a cada una de las dos wallets.

### 5.3 Si la prueba toca Binance (retiro o depósito)

Comisiones de retiro de USDT en Binance, medidas hoy en su endpoint público:

| Red | Comisión | Retiro mínimo |
|---|---|---|
| **Polygon (MATIC)** | **0.03 USDT** | **3 USDT** |
| BSC | 0.01 USDT | 3 USDT |
| Arbitrum | 0.3 USDT | 3 USDT |
| Ethereum | 0.6 USDT | 5 USDT |
| Tron | 2 USDT | 5 USDT |

**Con 1 dólar no se puede probar contra Binance: el retiro mínimo es 3 USDT.** La prueba realista contra
Binance cuesta 3.03 USDT por pierna. Polygon es la red correcta: es la más barata después de BSC y la que ya
usa la app.

No pude medir Bybit: su endpoint de comisiones exige llaves de la cuenta.

### 5.4 Cruce entre cadenas (LI.FI) — cotización pública real

1 USDT en Polygon → USDC en Base, ruta `across`:

```
entra 0.9971 USD  →  sale 0.9901 USD        (0.70 % de merma)
comisiones: LIFI fija 0.0025 | relayer 0.0001 | gas del relayer 0.0029
gas propio: 0.0064 USD en POL
```

Total sobre 1 dólar: alrededor de **1.3 %**.

### 5.5 Moneda local (Onramper) — no medible hoy

No hay llaves de Onramper en producción. Su API pública responde `503` sin llave y `/supported` devuelve
listas vacías. **No puedo decirle a Carlos cuánto cuesta meter o sacar bolívares o pesos colombianos**
hasta que existan esas llaves o se decida que la primera versión va solo con P2P.

## 6. Detalles de pantalla que encontré de paso

1. En `/sign-up`, todo está en español menos el campo de contraseña, que dice **"Create a password"** en inglés.
2. `/operate` se ve sin sesión y ofrece Comprar, Enviar, Retirar y VanLink sin avisar que todo está en pausa,
   mientras que `/send` y `/receive` sí lo avisan. Es una incoherencia que confunde.
3. El fondo es negro absoluto. La LEY DE LA CASA prohíbe el negro absoluto: va oscuro con tinte.

## 7. Lo que falta decidir (es de Luis, no lo decido yo)

1. **¿Se prende el movimiento de dinero en producción?** Es poner `POLYGON_USDT_MAINNET_ENABLED=true` y
   `WALLET_PROVISIONING_ENABLED=true` en *production*. El propio código advierte que prenderlo equivale a
   aprobar movimiento de dinero real.
2. **Confirmar que `ALCHEMY_API_KEY` trae valor** en producción (es de tipo sensible y no se puede leer).
3. **Forma de la prueba.** Recomiendo: 1 USDT de ida y vuelta entre dos wallets de la app (cuesta 0.26 % de red),
   y **aparte** una prueba de 3.03 USDT contra Binance, porque con 1 dólar Binance no deja.
4. **Fondeo.** Para la prueba hacen falta, por wallet, unos 0.05 POL (≈ 0.004 USD) y el USDT del envío.
5. **Gas.** Hoy un usuario con solo USDT no puede enviar. ¿Se aprueba una wallet de gas de la casa, o el
   usuario tiene que conseguir POL por su cuenta? Esto le va a pegar a Carlos en la primera demostración.
6. **Onramper y LI.FI:** llaves, o decidir que la versión 1 de APSUS sale sin moneda local, solo P2P.
7. **Marca APSUS:** no existe repo ni dominio. `cripto.apsus.live` no tiene DNS. ¿App aparte con marca APSUS,
   o la misma VanDeFi con la marca cambiada?
8. **Recuperación por correo en Turnkey:** la condición 4 del `PLAN-PRUEBA-E2E-USDT.md` sigue sin evidencia
   de haberse probado con un navegador limpio.

## 8. Cómo reproducir estas mediciones

```
curl -s https://vandefi.live/api/polygon/availability
curl -s https://www.binance.com/bapi/capital/v1/public/capital/getNetworkCoinAll   # comisiones de retiro
curl -s 'https://li.quest/v1/quote?fromChain=137&toChain=8453&...'                 # cotización LI.FI
curl -s https://api.exchange.coinbase.com/products/POL-USD/ticker                  # precio de POL
# gas de Polygon: eth_estimateGas de un transfer de 1 USDT contra el contrato del ADR-009
```
