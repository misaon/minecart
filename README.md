# Minecart

Důlní vozík jede po vygenerované trati jen setrvačností a hráč má jediné ovládání: brzdu.
Cílem je dojet co nejdál. Hra běží v prohlížeči jako PWA, na desktopu i na telefonu, a stojí
na enginu [LittleJS](https://github.com/KilledByAPixel/LittleJS) s fyzikou Box2D.

## Spuštění

```bash
pnpm install
```

```bash
pnpm dev
```

Hra pak běží na http://localhost:5173. Server poslouchá i v lokální síti, takže ji na iPhonu
otevřeš přes adresu `Network`, kterou Vite vypíše do terminálu.

## Ovládání

| Zařízení   | Brzda                                     | Pauza                  |
| ---------- | ----------------------------------------- | ---------------------- |
| Klávesnice | mezerník, šipka dolů, S nebo B            | Esc nebo P             |
| Myš        | držet levé tlačítko kdekoli mimo tlačítka | tlačítko vpravo nahoře |
| Dotyk      | držet prst kdekoli na obrazovce           | tlačítko vpravo nahoře |

V menu fungují šipky, mezerník a Enter.

## Jak se hraje

Vozík dostane na startu postrčení a dál ho pohání jen sklon trati. Jízda končí, když se vozík
zastaví, sjede z kopce zpátky, spadne do propasti, převrátí se na hlavu jezdce nebo nevydrží
tvrdý dopad.

- Před hřebeny, skoky a srázy stojí rychlostní cedule. Stejný limit ukazuje i značka vlevo dole
  a rychloměr zčervená, když ho překračuješ.
- Brzdění stojí energii. Kdo brzdí víc, než musí, nevyjede další kopec.
- Brzda ve vzduchu zastaví roztočená kola a vozík se tím překlopí nosem dolů. Dá se tak
  srovnat dopad po skoku.
- Mince jsou za ujetou vzdálenost (jedna za 4 m) a za ty posbírané na trati. V dílně se za ně
  kupují ložiska, brzdy, odpružení a zátěž, každé v osmi úrovních.

Mince, rekordy, vylepšení a nastavení se ukládají do `localStorage` prohlížeče.

## Skripty

| Příkaz                     | Účel                                                            |
| -------------------------- | --------------------------------------------------------------- |
| `pnpm dev`                 | vývojový server s automatickým reloadem                         |
| `pnpm check`               | typová kontrola, ESLint, Prettier a testy najednou              |
| `pnpm test`                | unit testy (Vitest)                                             |
| `pnpm lint`, `pnpm format` | ESLint a Prettier samostatně                                    |
| `pnpm build`               | produkční build do `dist/`                                      |
| `pnpm preview`             | produkční build včetně service workeru na http://localhost:4173 |
| `pnpm icons`               | ikony PWA z `public/favicon.svg`                                |

## PWA a telefon

Offline režim a instalaci přes service worker ověříš na `pnpm preview`. Na iPhonu se service
worker spustí jen přes HTTPS, takže plnou PWA tam uvidíš až po nasazení buildu na nějaký
hosting. Přes `pnpm dev` v lokální síti hra na telefonu běží, jen bez offline režimu.
iOS neumí u PWA zamknout orientaci, proto hra funguje na šířku i na výšku.

## Struktura

Popis modulů, pravidla pro rozšiřování a nástroje pro ladění jsou v [AGENTS.md](AGENTS.md).
Stejný soubor čtou i AI asistenti.

Ladicí hodnoty jsou na třech místech: trať a prostředí v
[src/environments/meadow.ts](src/environments/meadow.ts), fyzika vozíku a vylepšení v
[src/cart/stats.ts](src/cart/stats.ts) a ceny v
[src/progression/economy.ts](src/progression/economy.ts).

## AI asistenti

LittleJS má oficiální plugin pro Claude Code. Projekt ho deklaruje v `.claude/settings.json`,
na každém počítači se ale musí jednou zaregistrovat jeho marketplace a plugin nainstalovat:

```bash
claude plugin marketplace add KilledByAPixel/LittleJS-AI
```

```bash
claude plugin install littlejs@littlejs-ai --scope project
```

Přesná reference API pro nainstalovanou verzi enginu je v
`node_modules/littlejsengine/REFERENCE.md`.

## Co prototyp zatím neumí

- Jediné prostředí (louka) a jediný vzhled vozíku. Uložená data už s dalšími počítají.
- Trať se generuje pro každou jízdu nová. Pevný seed pro budoucí žebříček se zapíná přes
  `fixedSeed` v prostředí.
- Zvuky jsou generované přes ZzFX a nejsou odladěné poslechem.
- Obtížnost je vyladěná simulacemi s botem. Hraní člověkem ji ještě upraví.
