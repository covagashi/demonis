# demonis-kotlin

Modernized Demonis 1.8.60 server — Kotlin migration in progress.

Source lineage: Demonis game server (Dofus Retro client **1.43.7**), a heavily
extended StarLoco-family emulator — heroes multi-account, kolizeum
(gladiatrool), Frigost quests/bosses, achievements, modernclass (Forgelance),
auto-HDV, prestige, maging, navigation graph, world bots.

## Layout

```
game/   — game server (port 5557 in dev config; protocol 1.43.7)
login/  — login server (port 1135 client-facing, 6667 exchange)
tools/smoke/ — headless protocol smoke tests (Python, no deps)
game/sql/ — post-import migrations (prestige columns, shortcuts)
```

## Build & run

```bash
./gradlew build                 # java+kotlin joint build, Java 21 toolchain
docker compose up -d mariadb    # then import dumps (see header comment)
./gradlew :login:runLogin       # :1135 + :6667
./gradlew :game:runGame         # :5557 (avoids pippop's :5555)
```

Smoke: `python3 tools/smoke/demonis_smoke.py` (sl1/sl1, char 30 Mully).

## Migration status

See `MIGRATION.md` for the Java→Kotlin playbook. Conversion is mechanical and
signature-preserving; Java+Kotlin compile jointly so the tree stays buildable
at every step.
