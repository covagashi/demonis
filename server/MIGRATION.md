# Java → Kotlin conversion playbook (Demonis → Kotlin)

Conversion **mecánica y fiel**. No se rediseña, no se "mejora", no se renombran
APIs públicas. El objetivo de esta fase es bytecode-equivalente, no idiomático.
La capa idiomática viene después, cuando queden 0 `.java`.

## Reglas duras

1. **Misma clase, mismo paquete, mismos nombres públicos.** `Player.getKamas()`
   en Java → Kotlin `var kamas` genera `getKamas()` — los callers Java siguen
   compilando sin tocarse. Si el getter tiene lógica custom, conviértelo como
   `fun getKamas()` explícito o getter con lógica — nunca cambies la firma.
2. **Statics**: clase de utilidades con solo statics → `object Foo` con
   `@JvmStatic` en cada método/constante que el Java restante pueda llamar
   (`SocketManager.send(p, x)` debe seguir compilando). Singleton
   `Foo.INSTANCE` / `World.world` → `object` + `@JvmField val INSTANCE = this`
   o el patrón exacto que el código Java use.
3. **Orden por archivo: escribe `.kt` → BORRA el `.java` → compila.** El `.java`
   y el `.kt` NO pueden coexistir (redeclaration). Si el árbol no compila por tu
   archivo, arregla TU `.kt`; si no hay manera, `git checkout -- <archivo>.java`
   y borra el `.kt` — nunca quedes con los dos ni con un `.kt` roto.
   Si una firma hace fallar Java callers en otros paquetes, la firma está mal —
   arregla TU archivo, no los callers.
4. **`./gradlew :game:compileJava`** (compila Kotlin+Java conjunto) debe quedar
   verde. Errores en archivos de otros paquetes pueden venir de conversiones
   ajenas en curso — ignóralos; los tuyos, nunca.
5. **No commitees.** Yo integro y commiteo por lotes.

## Trampas conocidas Java→Kotlin (verificadas en la migración StarLoco)

- **`expr as Tipo` entre primitivos CRASHEA**: `(float)x` → `x.toFloat()`,
  `(char)0x0A` → `0x0A.toChar()` o `'\n'`. Jamás `x as Float` donde `x` es
  `Int`. OJO: también aplica a variables, no solo literales, y a
  `Math.ceil(d) as Int` → `.toInt()`.
- **`split()`: Java usa regex, Kotlin con String usa literal.**
  Java `s.split("\\|")` → Kotlin `s.split('|')`.
  Java `s.split("\\|", -1)` (keep-empty) → Kotlin `s.split('|')`
  (Kotlin ya conserva vacíos por defecto — OJO, Java `split` SIN limit *borra*
  vacíos finales; si el original usa el comportamiento default de Java y el
  código depende de ello, reproduce con `.dropLastWhile { it.isEmpty() }`).
  Si el regex es complejo → `s.split("regex".toRegex())`.
- **Bitwise**: `a & b` → `a and b`, `|` → `or`, `^` → `xor`, `<<` → `shl`,
  `>>` → `shr`, `>>>` → `ushr`, `~a` → `a.inv()`. Son **funciones infix**,
  no operadores.
- **`switch` con fall-through**: Java cae al siguiente case; Kotlin `when` no.
  Reproduce la semántica (duplica el bloque o usa `if` en cadena).
  Dos casos se colaron y se arreglaron el 9-nov-2026 (sprint 47 del cliente): `parseFightInfos`
  (`fight/FightPackets.kt`, `fL` salía cortado en PvM) y `tpCim` (`kernel/Constant.kt`, el fantasma
  no iba al cementerio en las zonas 3, 4, 6, 18, 25, 27 y 41). Búsqueda que los encontró: ramas
  `X -> { }` vacías seguidas de otra rama, comparadas con su `case` del Java.
- **`return` dentro de lambdas**: en Java-equivalent forEach el `continue`
  es `return@forEach` en Kotlin; un `return` pelado sale de la FUNCIÓN —
  bug silencioso mortal. Si dudas, convierte el `forEach` a `for` loop.
- **`!!` NUNCA** salvo paridad estricta de NPE. Si Java hacía
  `Foo f = get(); if (f == null) return;` → Kotlin `val f = get() ?: return`.
  `val f = get()!!` + `if (f == null)` es check muerto que lanza NPE antes.
- **`lateinit`**: solo si Java garantizaba asignación antes de uso. Si el
  código leía el campo para comprobar "inicializado", era `null` en Java →
  usa `var x: T? = null` y chequea `x != null`, NO `lateinit` + try/catch.
- **equals/hashCode/toString** → `override fun`.
- **`char`**: `'a'` igual; `char + int` → `'a'.code + n`; `charAt(i)` → `[i]`.
- **Arrays**: `int[]` → `IntArray`, `String[]` → `Array<String>`,
  `new int[n]` → `IntArray(n)`, `Arrays.fill/sort/copyOf` → mismas
  (`java.util.Arrays` sigue existiendo — úsala, cero drama).
- **try-with-resources** → `.use { }`. **`synchronized(x){}`** →
  `synchronized(x) {}` (existe la función). **`volatile`** → `@Volatile`.
- **Colecciones Java**: conserva `HashMap`/`ArrayList` explícitos donde el
  tipo concreto importa (serialización, orden, mutación concurrente).
  `ConcurrentHashMap` igual.
- **`Map.of`/`List.of`** → `mapOf`/`listOf` (inmutables — si el código luego
  muta, usa `mutableMapOf`/`mutableListOf` o `HashMap`).
- **Inner classes**: clase interna que toca campos del outer → `inner class`.
  Estática → nested sin `inner`.
- **`Math.*`**: puedes seguir usando `java.lang.Math` — mismo resultado, cero
  riesgo. `Math.ceil(x).toInt()` etc.
- **`String.format`** → `String.format(...)` igual o `"${...}"` — cuidado con
  locales (`Locale.FRANCE` en decimales importa: `%.2f` con coma).
- **`instanceof` + cast** → `is` + smart-cast.
- **`@Override` implícito** → `override` explícito obligatorio.
- **Package-private → `public`, NUNCA `internal`**: Kotlin `internal` manglea
  el nombre en bytecode (`foo$game()`) — los callers Java `foo.bar()` dejan de
  compilar. Un miembro package-private Java llamado desde otras clases Java →
  `public` en Kotlin (amplía visibilidad; se endurece en fase de idiomatización).
- **Boolean getters**: Java `isFoo()`/`setFoo()` → Kotlin `var isFoo` genera
  exactamente `isFoo()`/`setFoo()`. Si el getter es sobre tipo no-boolean o
  nombre irregular → `@get:JvmName("isFoo")` o `fun isFoo()` explícito.
- **`getX()` con lógica** → `fun getX()` explícito conserva el bytecode name.
- **Checked exceptions**: Kotlin no las declara — `@Throws` solo si Java
  callers hacen try/catch checked (raro, pero MINA handlers lanzan Exception).
- **`compareTo`/`==`**: `==` en Kotlin es equals estructural (Java `equals`),
  `===` es identidad (Java `==`). La mayoría de `==` Java sobre objetos que
  quieren identidad → `===`. Sobre primitivos → `==`.
- **Enums**: `enum class` — `values()` → `entries` o `values()` (ambos ok),
  `switch` sobre enum → `when`.
- **`this` ambiguo** en lambdas/handlers → etiqueta o alias explícito.
- **Regex literals** en `matches()`/`replaceAll()` → Kotlin mismas
  funciones aceptan Regex — `String.replaceAll(regex, repl)` existe igual.
- **Unicode**: Demonis usa `ù` en framing y literales UTF-8 — conserva los
  caracteres tal cual, no los escapes.
- **`public static final`** constantes → `const val` (en object/top-level)
  o `@JvmField val` si no es compile-time constant.

## Protocolo — NO TOCAR semántica

Framing `ù` (3 partes base64ùchecksumùcomando), NUL-terminated, GI cyrillique
`І→I`, GDM corto, `HS` char-switch, `YHT|`/`YHQ|` heroes JSON — todo eso es
**wire contract 1.43.7**: se convierte literal, no se reinterpreta.

## Verificación por archivo

Tras convertir un archivo: `./gradlew :game:compileJava -q` debe pasar para
tus archivos (otros paquetes pueden romper transitoriamente por trabajo
paralelo — filtra por los tuyos). Un `.kt` que no compila NUNCA se queda
roto: o lo completas o lo reviertes a `.java` y sigues con otro.
