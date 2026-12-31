#!/usr/bin/env python3
"""Test dei controlli che run-frontend-tests.py fa prima dei test dell'app: la versione uguale in sw.js e in
js/update.js, le misure del testo dei fogli di stile (css/*.css) che seguono «Dimensione testo» dell'iPhone, la larghezza
della disposizione per il computer uguale nel <link> di css/pc.css e in js/computer.js, i testi sulla privacy che
nominano le note delle attività e quello che si condivide, l'elenco dei file da cui l'app si apre e le loro impronte.

Senza dipendenze. Dalla cartella del repository:
    python3 -B -m unittest discover -s .github/scripts -p "test_*.py"
"""
from __future__ import annotations

import importlib.util
import os
import pathlib
import shutil
import subprocess
import tempfile
import unittest

HERE = pathlib.Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location("run_frontend_tests", HERE / "run-frontend-tests.py")
runner = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(runner)
REAL_APP_DIR = runner.APP_DIR


class FakeApp(unittest.TestCase):
    """Ogni test scrive i suoi file in una cartella dell'app finta, che prende il posto di quella vera."""

    def setUp(self) -> None:
        self._dir = tempfile.TemporaryDirectory()
        self.app = pathlib.Path(self._dir.name)
        runner.APP_DIR = self.app

    def tearDown(self) -> None:
        runner.APP_DIR = REAL_APP_DIR
        self._dir.cleanup()

    def write(self, name: str, text: str) -> None:
        path = self.app / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")


class FontSizes(FakeApp):
    def problems(self, css: str) -> list[str]:
        """Le righe segnalate da check_font_sizes() per questo foglio di stile, oppure [] se lo accetta."""
        self.write("css/style.css", css)
        message = runner.check_font_sizes()
        if message is None:
            return []
        return [line.strip() for line in message.splitlines() if line.startswith("  riga ")]

    def test_accetta_le_misure_che_crescono_con_il_testo(self) -> None:
        css = "\n".join([
            "html { font-size: 106.25%; }",
            ".a { font-size: calc(15 * var(--px)); }",
            ".b { font-size: calc(13 * var(--px-ui)); }",
            ".c { font-size: max(16px, calc(16 * var(--px))); }",
            ".d { font-size: clamp(calc(22 * var(--px)), 6.2vw, calc(26 * var(--px))); }",
            ".e {",
            "  font-size: calc(12 * var(--px));",
            "}",
            ".f { font-size: 1.2em; }",
            ".g { font-size: inherit; }",
            "@supports (font: -apple-system-body) { html { font: -apple-system-body; } }",
        ])
        self.assertEqual(self.problems(css), [])

    def test_accetta_un_px_fisso_che_dice_perche(self) -> None:
        css = "\n".join([
            ".emoji { font-size: 24px; line-height: 1; } /* px fisso: emoji nel riquadro */",
            ".timer {",
            "  font-size: clamp(40px, min(16vw, 8.5vh), 76px); /* px fisso: il timer segue lo schermo */",
            "}",
        ])
        self.assertEqual(self.problems(css), [])

    def test_ferma_un_px_senza_var_px_e_senza_commento(self) -> None:
        css = "\n".join([
            ".a { font-size: calc(15 * var(--px)); }",
            ".b { font-size: 15px; }",
            ".c {",
            "  font-size: clamp(12px, 3vw, 18px);",
            "}",
            ".d { font-size: 13px; } /* in px perché sì */",
        ])
        self.assertEqual(self.problems(css), [
            "riga 2: font-size: 15px",
            "riga 4: font-size: clamp(12px, 3vw, 18px)",
            "riga 6: font-size: 13px",
        ])

    def test_guarda_ogni_dichiarazione_della_riga(self) -> None:
        css = ".a { font-size: calc(15 * var(--px)); } .b { font-size: 14px; }"
        self.assertEqual(self.problems(css), ["riga 1: font-size: 14px"])

    def test_segue_una_dichiarazione_che_va_a_capo(self) -> None:
        css = "\n".join([
            ".a {",
            "  font-size:",
            "    15px;",
            "}",
            ".b {",
            "  font-size: clamp(12px,",
            "    3vw, 18px);",
            "}",
            ".c {",
            "  font-size:",
            "    calc(15 * var(--px));",
            "}",
            ".d {",
            "  font-size:",
            "    24px; /* px fisso: emoji nel riquadro */",
            "}",
            ".e {",
            "  font-size: /* px fisso: simbolo nel riquadro */",
            "    20px;",
            "}",
        ])
        self.assertEqual(self.problems(css), [
            "riga 2: font-size: 15px",
            "riga 6: font-size: clamp(12px, 3vw, 18px)",
        ])

    def test_guarda_anche_la_misura_dentro_font(self) -> None:
        css = "\n".join([
            ".a { font: 14px/1.4 ui-monospace, monospace; }",
            ".b { font: 800 calc(14 * var(--px))/1.2 var(--font); }",
            ".c { font: inherit; }",
            "@supports (font: -apple-system-body) { html { font: -apple-system-body; } }",
            ".d { font: 800 clamp(28px, 9vw, 36px)/1.15 monospace; } /* px fisso: segue lo schermo */",
            ".e { font-family: var(--font); font-weight: 700; font-variant-numeric: tabular-nums; }",
            "@font-face { font-family: Prova; src: url(prova.woff2); }",
        ])
        self.assertEqual(self.problems(css), ["riga 1: font: 14px/1.4 ui-monospace, monospace"])

    def test_guarda_anche_le_variabili_del_testo(self) -> None:
        css = "\n".join([
            ":root {",
            "  --font: system-ui, sans-serif;",
            "  --titolo-font-size: 20px;",
            "  --nota-font: 600 13px/1.3 var(--font);",
            "  --chip-font-size: calc(13 * var(--px-ui));",
            "  --tap: 44px;",
            "}",
        ])
        self.assertEqual(self.problems(css), [
            "riga 3: --titolo-font-size: 20px",
            "riga 4: --nota-font: 600 13px/1.3 var(--font)",
        ])

    def test_non_legge_il_testo_dei_commenti(self) -> None:
        css = "\n".join([
            "/* prima era font-size: 15px; ora cresce con il testo */",
            ".a { font-size: calc(15 * var(--px)); }",
            "/*",
            "  .b { font-size: 13px; }",
            "*/",
            ".c {",
            "  /* px fisso: questo commento è della riga sopra, non della misura */",
            "  font-size: 12px;",
            "}",
        ])
        self.assertEqual(self.problems(css), ["riga 8: font-size: 12px"])

    def test_il_messaggio_spiega_la_regola(self) -> None:
        self.write("css/style.css", ".b { font-size: 15px; }\n")
        message = runner.check_font_sizes()
        self.assertIn("calc(N * var(--px))", message)
        self.assertIn("px fisso", message)

    def test_guarda_ogni_foglio_di_stile_e_dice_quale(self) -> None:
        self.write("css/style.css", ".a { font-size: calc(15 * var(--px)); }\n")
        self.write("css/pc.css", ".tab {\n  font-size: 15px;\n}\n.b { font: 600 calc(13 * var(--px)) sans-serif; }\n")
        message = runner.check_font_sizes()
        self.assertIsNotNone(message)
        self.assertIn("css/pc.css:\n  riga 2: font-size: 15px", message)
        self.assertNotIn("css/style.css:", message)
        self.write("css/pc.css", ".tab { font-size: calc(15 * var(--px)); }\n")
        self.assertIsNone(runner.check_font_sizes())


class Versions(FakeApp):
    def versions(self, cache: str, code: str, page: str) -> str | None:
        self.write("sw.js", f"// Service worker\nconst CACHE_VERSION = '{cache}';\nconst APP_FILES = [];\n")
        self.write("js/update.js", f"(function (Aura) {{\n  const VERSION = '{code}';\n}})(window.Aura);\n")
        self.write("index.html", f'<!doctype html>\n<html lang="it" data-version="{page}">\n')
        return runner.check_versions()

    def test_accetta_tre_versioni_uguali(self) -> None:
        self.assertIsNone(self.versions("aura-tasks-v27", "aura-tasks-v27", "aura-tasks-v27"))

    def test_ferma_una_versione_diversa(self) -> None:
        for which in range(3):
            names = ["aura-tasks-v27"] * 3
            names[which] = "aura-tasks-v28"
            message = self.versions(*names) or ""
            self.assertIn("aura-tasks-v28", message)
            self.assertIn("aura-tasks-v27", message)

    def test_ferma_una_versione_che_manca(self) -> None:
        self.versions("aura-tasks-v27", "aura-tasks-v27", "aura-tasks-v27")
        self.write("index.html", '<!doctype html>\n<html lang="it">\n')
        self.assertEqual(runner.check_versions(), "Versione non trovata in index.html")
        self.write("js/update.js", "(function () {})();\n")
        self.assertEqual(runner.check_versions(), "Versione non trovata in js/update.js")


class WideLayout(FakeApp):
    def wide(self, link: str, script: str) -> str | None:
        self.write("index.html", f"<!doctype html>\n<head>\n  {link}\n</head>\n")
        self.write("js/computer.js", f"(function (Aura) {{\n  {script}\n}})(window.Aura);\n")
        return runner.check_wide_layout()

    def test_accetta_la_stessa_larghezza(self) -> None:
        link = '<link rel="stylesheet" href="css/pc.css" media="(min-width: 1200px)">'
        self.assertIsNone(self.wide(link, "const WIDE = '(min-width: 1200px)';"))
        # Gli attributi del <link> in un altro ordine
        link = '<link media="(min-width: 1200px)" rel="stylesheet" href="css/pc.css">'
        self.assertIsNone(self.wide(link, "const WIDE = '(min-width: 1200px)';"))

    def test_ferma_due_larghezze_diverse(self) -> None:
        link = '<link rel="stylesheet" href="css/pc.css" media="(min-width: 1100px)">'
        message = self.wide(link, "const WIDE = '(min-width: 1200px)';")
        self.assertIn("(min-width: 1100px)", message)
        self.assertIn("(min-width: 1200px)", message)

    def test_ferma_un_link_senza_media_o_che_manca(self) -> None:
        script = "const WIDE = '(min-width: 1200px)';"
        self.assertIn("css/pc.css", self.wide('<link rel="stylesheet" href="css/pc.css">', script))
        self.assertIn("css/pc.css", self.wide('<link rel="stylesheet" href="css/style.css">', script))

    def test_ferma_wide_che_manca(self) -> None:
        link = '<link rel="stylesheet" href="css/pc.css" media="(min-width: 1200px)">'
        self.assertEqual(self.wide(link, "const LARGA = 1200;"), "WIDE non trovato in js/computer.js")


class PrivacyWords(FakeApp):
    """I quattro testi sulla privacy che devono nominare le note delle attività (P-010, passo 10.1) e le cose da spuntare
    (P-016, passo 16.1)."""

    PHONE = '<section class="panel" aria-labelledby="privacy-phone-title"><p>{}</p></section>'
    TEXT = '<p class="panel__note" data-privacy="{}">{}</p>'

    def page(self, phone: str = "Le note e le cose da spuntare sono testo semplice.", **texts: str) -> str | None:
        parts = [self.PHONE.format(phone)]
        for name in ("account", "backup", "assistant"):
            parts.append(self.TEXT.format(name, "Il primo dei due testi."))
            parts.append(self.TEXT.format(name, texts.get(name, "Le attività, con le note, e le cose da spuntare.")))
        self.write("index.html", "\n".join(parts))
        return runner.check_privacy_words()

    def test_accetta_i_quattro_testi_con_le_note_e_le_cose_da_spuntare(self) -> None:
        self.assertIsNone(self.page())

    def test_ferma_ogni_testo_che_non_nomina_le_note(self) -> None:
        self.assertIn("«Sul telefono»", self.page(phone="Attività e cose da spuntare."))
        for name in ("account", "backup", "assistant"):
            message = self.page(**{name: "Le attività, notevoli e annotate, e le cose da spuntare."})  # «note» dentro un'altra parola non conta
            self.assertIn(name, message)
            self.assertIn("docs/note.md", message)

    def test_ferma_ogni_testo_che_non_nomina_le_cose_da_spuntare(self) -> None:
        self.assertIn("«Sul telefono»", self.page(phone="Attività, con le note."))
        for name in ("account", "backup", "assistant"):
            message = self.page(**{name: "Le attività, con le note, e altre cose."})
            self.assertIn(name, message)
            self.assertIn("docs/da-spuntare.md", message)

    def test_non_si_accontenta_di_una_classe_o_di_un_testo_che_manca(self) -> None:
        self.assertIn("account", self.page(account='<b class="note">Le attività</b>'))
        self.write("index.html", self.TEXT.format("account", "con le note"))
        self.assertEqual(runner.check_privacy_words().count(","), 2)  # mancano gli altri tre


class PrivacyShared(FakeApp):
    """Il testo sulla privacy di Siri, che deve nominare quello che si condivide dall'iPhone (P-010, passo 10.4)."""

    def check(self, *texts: str) -> str | None:
        self.write("index.html", "\n".join(f'<p class="panel__note" data-privacy="siri">{text}</p>' for text in texts))
        return runner.check_privacy_shared()

    def test_accetta_il_testo_che_lo_nomina(self) -> None:
        self.assertIsNone(self.check("La frase, e il link che condividi, restano sul server."))
        self.assertIsNone(self.check("La frase che detti.", "Quello che <b>condividi</b> resta sul server."))  # anche in un secondo testo

    def test_ferma_un_testo_che_non_lo_nomina(self) -> None:
        for text in (
            "La frase resta sul server. Il codice apre la tua casella: non condividerlo.",  # «condividerlo» parla del codice
            "Il link che condividi resta nella nota.",  # non dice dove passa
            '<b class="condividi">La frase</b> resta sul server.',
        ):
            self.assertIn("docs/condividi.md", self.check(text) or "", text)

    def test_un_testo_di_un_altra_funzione_non_conta(self) -> None:
        self.write("index.html", '<p data-privacy="claude">Quello che condividi resta sul server.</p>')
        self.assertIn("docs/condividi.md", runner.check_privacy_shared() or "")


class FoldsCheck(FakeApp):
    """Le righe che si aprono nei fogli lunghi (P-020, passo 20.1)."""

    ICON = '<svg class="icon"><use href="#i-chevron"></use></svg>'

    def check(self, summary: str, inside: str, classes: str = "steps") -> str | None:
        self.write("index.html", f'<p id="consent-note">Prima</p>\n<details class="{classes}">\n<summary>{summary}{self.ICON}</summary>\n'
                   f'{inside}\n</details>\n<br><p id="assistant-consent-note">Dopo</p>')
        return runner.check_folds()

    def test_accetta_una_riga_che_dice_che_cosa_c_e_dentro(self) -> None:
        self.assertIsNone(self.check("<span>Al server vanno solo il titolo e l'ora</span>", '<p id="note" data-privacy="reminders">Tutto</p>'))

    def test_ferma_una_riga_che_non_dice_niente(self) -> None:
        for summary in ("", "Altro", '<b aria-label="Che cosa c\'è dentro"></b>'):
            self.assertIn("riga 2", self.check(summary, "<p>Tutto</p>") or "", summary)

    def test_ferma_un_consenso_o_una_conferma_da_aprire(self) -> None:
        for name in ("assistant-consent-note", "claude-confirm-text", "sync-question"):
            message = self.check("Tutti i dettagli", f'<div><p>Tutto</p><p id="{name}">Accetti?</p></div>') or ""
            self.assertIn(name, message)

    def test_le_completate_restano_come_sono(self) -> None:
        self.assertIsNone(self.check("Completate", '<p id="history-confirm">Svuotare?</p>', classes="completed"))


class AppFiles(FakeApp):
    """APP_FILES di sw.js: i file da cui l'app si apre."""

    FILES = ["./index.html", "./manifest.webmanifest", "./js/app.js", "./icons/icon.svg", "./icons/shortcut.png"]

    def check(self, files: list[str], page: str = "") -> str | None:
        for name in self.FILES:
            self.write(name, "x")
        self.write("index.html", '<link rel="manifest" href="manifest.webmanifest"><script src="js/app.js" defer></script>' + page)
        self.write("manifest.webmanifest", '{"icons": [{"src": "icons/icon.svg"}], "shortcuts": [{"icons": [{"src": "icons/shortcut.png"}]}]}')
        rows = ",\n".join(f"  '{name}': ''" for name in files)
        self.write("sw.js", f"const APP_FILES = {{\n{rows}\n}};\n")
        return runner.check_app_files()

    def test_accetta_un_elenco_completo(self) -> None:
        self.assertIsNone(self.check(self.FILES))
        page = '<a href="#x"></a><img src="data:image/png;base64,x"><link href="https://altro.example/x.css"><!-- <script src="js/via.js"></script> -->'
        self.assertIsNone(self.check(self.FILES, page))  # niente file dell'app, qui

    def test_ferma_un_file_che_manca_dall_elenco(self) -> None:
        for name in ("js/app.js", "icons/icon.svg", "icons/shortcut.png"):  # la pagina, le icone e quelle delle scorciatoie
            self.assertIn(f"{name}: manca da APP_FILES", self.check([one for one in self.FILES if one != "./" + name]) or "")
        self.assertIn("images/a.webp: manca", self.check(self.FILES, '<img class="art" src="images/a.webp" alt="">') or "")

    def test_ferma_un_file_che_non_esiste_o_ripetuto(self) -> None:
        self.assertIn("js/nuovo.js: non esiste", self.check(self.FILES + ["./js/nuovo.js"]) or "")
        self.assertIn("js/app.js: è ripetuto", self.check(self.FILES + ["./js/app.js"]) or "")

    def test_ferma_un_sw_js_senza_elenco(self) -> None:
        self.write("sw.js", "const FILES = [];")
        self.assertEqual(runner.check_app_files(), "APP_FILES non trovato in sw.js")


class Prints(FakeApp):
    """Le impronte dei file in sw.js, e il comando che le scrive."""

    def setUp(self) -> None:
        super().setUp()
        self.write("sw.js", "const CACHE_VERSION = 'aura-tasks-v7';\nconst APP_FILES = {\n  './index.html': '',\n  './js/update.js': ''\n};\nconst DOPO = 1;\n")
        self.write("index.html", self.page("perché"))
        self.write("js/update.js", "(function () {\n  const VERSION = 'aura-tasks-v7';\n})();\n")

    @staticmethod
    def page(text: str, version: int = 7) -> str:
        return f'<!doctype html>\n<html lang="it" data-version="aura-tasks-v{version}">\n<p>{text}</p>\n'

    def command(self, *args: str) -> subprocess.CompletedProcess:
        script = pathlib.Path(runner.__file__).with_name("versione.mjs")
        return subprocess.run(["node", str(script), *args], capture_output=True, text=True, env={**os.environ, "AURA_APP": str(self.app)}, check=False)

    def test_ferma_un_impronta_vecchia_e_dice_come_rifarla(self) -> None:
        report = runner.check_prints() or ""
        self.assertIn("node .github/scripts/versione.mjs", report)
        self.assertIn("  index.html", report)

    @unittest.skipUnless(shutil.which("node"), "serve Node.js")
    def test_il_comando_scrive_le_impronte_e_la_versione(self) -> None:
        result = self.command("8")
        self.assertEqual((result.returncode, result.stdout.strip()), (0, "Versione 8, 2 file, 2 impronte cambiate"), result.stderr)
        self.assertIsNone(runner.check_prints())
        self.assertIsNone(runner.check_versions())
        self.assertIn("'aura-tasks-v8'", (self.app / "js/update.js").read_text(encoding="utf-8"))
        self.assertEqual((self.app / "index.html").read_text(encoding="utf-8"), self.page("perché", 8))
        self.assertIn("\n};\nconst DOPO = 1;\n", (self.app / "sw.js").read_text(encoding="utf-8"))
        self.assertIn("2 file, 0 impronte cambiate", self.command().stdout)
        self.write("index.html", self.page("poi", 8))
        self.assertIn("  index.html", runner.check_prints() or "")
        self.assertIn("Versione 8, 2 file, 1 impronte cambiate", self.command().stdout)

    @unittest.skipUnless(shutil.which("node"), "serve Node.js")
    def test_gli_a_capo_di_windows_non_contano(self) -> None:
        self.command()
        before = runner.app_files()
        (self.app / "index.html").write_bytes(self.page("perché").replace("\n", "\r\n").encode())
        self.assertIsNone(runner.check_prints())
        self.command()
        self.assertEqual(runner.app_files(), before)

    @unittest.skipUnless(shutil.which("node"), "serve Node.js")
    def test_il_comando_si_ferma_su_un_file_che_non_esiste(self) -> None:
        self.write("sw.js", (self.app / "sw.js").read_text(encoding="utf-8").replace("'',", "'',\n  './css/tolto.css': '',"))
        result = self.command()
        self.assertEqual(result.returncode, 1)
        self.assertIn("Non esiste ./css/tolto.css, che è in APP_FILES", result.stderr)
        (self.app / "index.html").unlink()
        self.assertIn("Non esiste index.html", self.command().stderr)
        self.assertEqual(self.command("otto").returncode, 1)


class Guide(FakeApp):
    """La guida «Che cosa sa fare Aura» nomina solo quello che nell'app c'è (P-017, passo 17.1)."""

    PAGE = '<symbol id="i-plus"></symbol><button>Più di una</button><!-- <button>Vecchio</button> -->'
    APP = "  const guidePlaces = {\n    many: () => open(),\n    // un commento\n    card: () => ({\n      enter: () => {}\n    })\n  };\n  const x = 'Un\\'ora prima';"

    def check(self, text: str = "Con «Più di una» e «Un\\'ora prima».", go: str = "many", icon: str = "plus", app: str = APP,
              own: str = "const x = 'Solo qui', y = 'Novità';") -> str | None:
        self.write("index.html", self.PAGE)
        self.write("js/app.js", app)
        self.write("js/ui-guide.js", own)
        self.write("js/guide.js", f"/* «Commento» */\n// «Altro commento»\nconst T = [{{ icon: '{icon}', text: '{text}', go: '{go}' }}, {{ go: 'card' }}];")
        return runner.check_guide()

    def test_accetta_i_nomi_che_ci_sono(self) -> None:
        self.assertIsNone(self.check())
        self.assertIsNone(self.check("Di' «latte e pane», poi «Condividi» in Safari."))  # una frase, e un pulsante che non è di Aura

    def test_ferma_un_pulsante_che_non_c_e_piu(self) -> None:
        for name in ("Vecchio", "Più di", "Solo qui"):  # nei commenti, solo un pezzo, nella guida stessa
            self.assertIn(f"«{name}»", self.check(f"Tocca «{name}»."))

    def test_una_voce_puo_nominare_le_parti_della_guida(self) -> None:
        self.assertIsNone(self.check("Stanno in «Novità»."))
        self.assertIn("«Novità»", self.check("Stanno in «Novità».", own="const x = 'Solo qui';"))

    def test_ferma_un_posto_che_manca_o_che_nessuno_usa(self) -> None:
        self.assertIn("go: 'nota'", self.check(go="nota"))
        self.assertIn("many: è tra i guidePlaces", self.check(go="card"))
        self.assertIn("go: 'many'", self.check(app="  const x = 'Un\\'ora prima';"))

    def test_ferma_un_argomento_senza_icona(self) -> None:
        self.assertIn("icon: 'stella'", self.check(icon="stella"))


class Lists(FakeApp):
    """Gli elenchi hanno il ruolo che Safari toglie a quelli senza pallini."""

    def check(self, page: str = '<ul class="a" role="list"></ul>', script: str = "") -> str | None:
        self.write("index.html", page)
        self.write("js/ui.js", script)
        return runner.check_lists()

    def test_accetta_gli_elenchi_con_il_ruolo(self) -> None:
        self.assertIsNone(self.check())
        self.assertIsNone(self.check('<!-- <ul> --><ol id="b" role="list"><li></li></ol>'))
        self.assertIsNone(self.check(script="const list = document.createElement('ul');\nlist.className = 'a';\nlist.setAttribute('role', 'list');"))

    def test_ferma_un_elenco_senza_ruolo(self) -> None:
        self.assertIn('<ul class="a">', self.check('<ul class="a"></ul>'))
        self.assertIn("js/ui.js:2: const rows", self.check(script="'use strict';\nconst rows = document.createElement('ol');\nrows.className = 'a';"))
        self.assertIn("js/ui.js:1: const a", self.check(script="const a = document.createElement('ul');\nb.setAttribute('role', 'list');"))  # il ruolo di un altro


class Contrast(FakeApp):
    """Il foglio dei temi a contrasto elevato vale solo per loro, con i colori di sistema."""

    LINK = '<link rel="stylesheet" href="css/contrast.css" media="(forced-colors: active)">'

    def check(self, css: str, link: str = LINK) -> str | None:
        self.write("index.html", link)
        self.write("css/contrast.css", css)
        return runner.check_contrast()

    def test_accetta_i_colori_di_sistema(self) -> None:
        self.assertIsNone(self.check(
            "/* color: #fff */\n.a { border: 1px solid ButtonText; background: Highlight; color: inherit !important; }\n"
            ".b { box-shadow: 0 0 0 1px CanvasText; outline: none; border: 0; stroke-width: 1; border-radius: 3px; }"))

    def test_ferma_un_colore_di_aura(self) -> None:
        for value in ("#5b3df5", "var(--accent)", "rgba(0, 0, 0, .5)", "white"):
            self.assertIn(f"background: {value}", self.check(f".a {{ background: {value}; }}"))

    def test_ferma_un_foglio_che_varrebbe_per_tutti(self) -> None:
        for link in ("", '<link rel="stylesheet" href="css/contrast.css">', f"<!-- {self.LINK} -->"):
            self.assertIn("forced-colors", self.check(".a { color: CanvasText; }", link))


class MoreContrast(FakeApp):
    """«Aumenta contrasto» cambia le stesse variabili nei due temi."""

    def check(self, light: str, dark: str) -> str | None:
        self.write("css/style.css", ":root {\n  --a: #111;\n  --b: #222;\n}\n@media (prefers-contrast: more) {\n"
                   f"  :root {{\n    {light}\n  }}\n  :root[data-theme=\"dark\"] {{\n    {dark}\n  }}\n  .c {{ display: none; }}\n}}\n")
        return runner.check_more_contrast()

    def test_accetta_gli_stessi_colori_nei_due_temi(self) -> None:
        self.assertIsNone(self.check("--a: #000;\n    --b: #000;", "--b: #fff;\n    --a: #fff;"))

    def test_ferma_un_colore_dimenticato_in_un_tema(self) -> None:
        self.assertIn("--b", self.check("--a: #000;\n    --b: #000;", "--a: #fff;"))
        self.assertIn("--b", self.check("--a: #000;", "--a: #fff;\n    --b: #fff;"))

    def test_ferma_un_nome_che_non_esiste(self) -> None:
        self.assertIn("--c", self.check("--a: #000;\n    --c: #000;", "--a: #fff;\n    --c: #fff;"))

    def test_ferma_un_foglio_senza_il_blocco(self) -> None:
        self.write("css/style.css", ":root {\n  --a: #111;\n}\n/* @media (prefers-contrast: more) {\n} */\n")
        self.assertIn("prefers-contrast", runner.check_more_contrast())


class RealApp(unittest.TestCase):
    """I file veri del repository passano i controlli."""

    def test_i_fogli_di_stile_seguono_dimensione_testo(self) -> None:
        self.assertIsNone(runner.check_font_sizes())

    def test_la_versione_e_uguale_nei_due_posti(self) -> None:
        self.assertIsNone(runner.check_versions())

    def test_la_disposizione_larga_e_uguale_nei_due_posti(self) -> None:
        self.assertIsNone(runner.check_wide_layout())

    def test_i_testi_sulla_privacy_nominano_le_note_e_le_cose_da_spuntare(self) -> None:
        self.assertIsNone(runner.check_privacy_words())

    def test_il_testo_sulla_privacy_di_siri_nomina_quello_che_si_condivide(self) -> None:
        self.assertIsNone(runner.check_privacy_shared())

    def test_nessun_consenso_sta_in_una_riga_da_aprire(self) -> None:
        self.assertIsNone(runner.check_folds())

    def test_le_impronte_dei_file_sono_quelle_giuste(self) -> None:
        self.assertIsNone(runner.check_prints())

    def test_i_file_per_aprirsi_senza_rete_ci_sono_tutti(self) -> None:
        self.assertIsNone(runner.check_app_files())

    def test_la_guida_nomina_solo_quello_che_c_e(self) -> None:
        self.assertIsNone(runner.check_guide())

    def test_gli_elenchi_hanno_il_loro_ruolo(self) -> None:
        self.assertIsNone(runner.check_lists())

    def test_il_contrasto_elevato_usa_i_colori_di_sistema(self) -> None:
        self.assertIsNone(runner.check_contrast())

    def test_aumenta_contrasto_cambia_gli_stessi_colori_nei_due_temi(self) -> None:
        self.assertIsNone(runner.check_more_contrast())


if __name__ == "__main__":
    unittest.main()
