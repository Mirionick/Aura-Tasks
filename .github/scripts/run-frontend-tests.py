#!/usr/bin/env python3
"""Esegue app-attivita/tests/index.html in Chrome headless, senza dipendenze Python."""
from __future__ import annotations

import base64
import functools
import hashlib
import html
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from html.parser import HTMLParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

APP_DIR = pathlib.Path(__file__).resolve().parents[2] / "app-attivita"
TEST_PAGE = "/tests/index.html"
TIMEOUT_SECONDS = 60
# Minimo di test frontend atteso: alzarlo quando vengono aggiunti nuovi test.
# Se scende, probabilmente un file di test non è stato caricato o è stato rimosso.
MIN_EXPECTED_TESTS = 2016


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        pass


def find_chrome() -> str:
    for candidate in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser"):
        executable = shutil.which(candidate)
        if executable:
            return executable
    raise RuntimeError("Chrome/Chromium non trovato nel runner GitHub Actions")


def check_versions() -> str | None:
    """La versione della cache (sw.js), del codice (js/update.js) e della pagina (index.html) devono essere la stessa."""
    patterns = {
        "sw.js": (APP_DIR / "sw.js", r"^const CACHE_VERSION = '([^']+)';"),
        "js/update.js": (APP_DIR / "js" / "update.js", r"^\s*const VERSION = '([^']+)';"),
        "index.html": (APP_DIR / "index.html", r"^<html [^>]*data-version=\"([^\"]+)\""),
    }
    found = {}
    for name, (path, pattern) in patterns.items():
        match = re.search(pattern, path.read_text(encoding="utf-8"), re.MULTILINE)
        if not match:
            return f"Versione non trovata in {name}"
        found[name] = match.group(1)
    if len(set(found.values())) > 1:
        return (
            f"CACHE_VERSION di sw.js ({found['sw.js']}), VERSION di js/update.js ({found['js/update.js']}) e data-version di "
            f"index.html ({found['index.html']}) devono essere uguali: le scrive «node .github/scripts/versione.mjs»."
        )
    return None


def check_font_sizes() -> str | None:
    """«Dimensione testo»: nei fogli di stile dell'app (css/*.css: style.css e pc.css, quello del computer) le misure
    del testo in px (in font-size, dentro font e nelle variabili che finiscono così, come --titolo-font-size) passano
    da --px (o --px-ui), così crescono con il testo scelto sull'iPhone e con lo zoom del browser. Un px fisso voluto
    (emoji nei riquadri fissi, barra delle schede) dice perché, con il commento «px fisso: …» su una riga della
    dichiarazione.
    Una dichiarazione può andare a capo; il testo dei commenti non conta, a parte «px fisso»."""
    report = []
    for path in sorted((APP_DIR / "css").glob("*.css")):
        css = path.read_text(encoding="utf-8")
        lines = css.split("\n")
        # I commenti diventano spazi e i loro a capo restano: posizioni e numeri di riga sono quelli del file
        code = re.sub(r"/\*.*?\*/", lambda comment: re.sub(r"[^\n]", " ", comment.group(0)), css, flags=re.DOTALL)
        fixed = []
        for match in re.finditer(r"((?:--[-\w]*)?font(?:-size)?)\s*:\s*([^;{}]+)", code):
            prop, value = match.group(1), " ".join(match.group(2).split())
            if "px" not in value or "var(--px" in value:
                continue
            first = code.count("\n", 0, match.start()) + 1
            last = code.count("\n", 0, match.end()) + 1
            if any("px fisso" in lines[number - 1] for number in range(first, last + 1)):
                continue
            fixed.append(f"  riga {first}: {prop}: {value}")
        if fixed:
            report.append(f"css/{path.name}:")
            report.extend(fixed)
    if report:
        return (
            "Nei fogli di stile dell'app (css/*.css) le misure del testo (in font-size, dentro font e nelle variabili "
            "che finiscono così) si scrivono calc(N * var(--px)), dove N è la misura in px con il testo normale, così "
            "seguono «Dimensione testo» dell'iPhone. Un px fisso voluto porta il commento «px fisso: perché» su una "
            "riga della dichiarazione. Da sistemare:\n" + "\n".join(report)
        )
    return None


def check_wide_layout() -> str | None:
    """Aura sul computer (P-007): la disposizione larga comincia alla stessa larghezza per il foglio di stile e per gli
    script. Il <link> di css/pc.css in index.html ha media uguale a WIDE di js/computer.js: se fossero diversi, per
    qualche larghezza «La tua giornata» comparirebbe anche sul telefono, o mancherebbe accanto alla lista di Focus."""
    page = (APP_DIR / "index.html").read_text(encoding="utf-8")
    script = (APP_DIR / "js" / "computer.js").read_text(encoding="utf-8")
    link = re.search(r'<link\b[^>]*\bhref="css/pc\.css"[^>]*>', page)
    media = re.search(r'\bmedia="([^"]*)"', link.group(0)) if link else None
    wide = re.search(r"^\s*const WIDE = '([^']+)';", script, re.MULTILINE)
    if not media:
        return 'In index.html manca il <link> di css/pc.css con media="…" (la disposizione per il computer)'
    if not wide:
        return "WIDE non trovato in js/computer.js"
    if media.group(1) != wide.group(1):
        return (
            f'Il <link> di css/pc.css in index.html vale per media="{media.group(1)}", ma WIDE di js/computer.js è '
            f"'{wide.group(1)}': devono essere uguali (docs/computer.md)."
        )
    return None


# Quello che i quattro testi sulla privacy devono nominare: come si chiama, la parola da trovare e la specifica
PRIVACY_WORDS = (
    ("le note delle attività", r"\bnote\b", "docs/note.md"),
    ("le cose da spuntare", r"\bcose da spuntare\b", "docs/da-spuntare.md"),
)


def check_privacy_words() -> str | None:
    """Le note delle attività (P-010, passo 10.1) e le cose da spuntare (P-016, passo 16.1) sono testo libero, e con
    l'accesso fatto vanno al server: i quattro testi sulla privacy di index.html che ne parlano devono continuare a
    nominarle. Tre stanno accanto alla loro funzione (data-privacy="…") e il foglio «Privacy» li ripete; il quarto è «Sul
    telefono», nel foglio «Privacy»."""
    page = (APP_DIR / "index.html").read_text(encoding="utf-8")
    texts = {name: "" for name in ("account", "backup", "assistant")}
    for name, text in re.findall(r'<p\b[^>]*\bdata-privacy="([^"]+)"[^>]*>(.*?)</p>', page, re.DOTALL):
        if name in texts:
            texts[name] += " " + text
    phone = re.search(r'<section\b[^>]*\baria-labelledby="privacy-phone-title"[^>]*>(.*?)</section>', page, re.DOTALL)
    texts["«Sul telefono»"] = phone.group(1) if phone else ""
    for what, word, spec in PRIVACY_WORDS:
        missing = [name for name, text in texts.items() if not re.search(word, re.sub(r"<[^>]+>", " ", text))]
        if missing:
            return f"In index.html questi testi sulla privacy non nominano {what}: " + ", ".join(missing) + f" ({spec})."
    return None


def check_privacy_shared() -> str | None:
    """Dall'iPhone un link o un testo condiviso con Aura passa dalla casella di Siri, sul server (P-010, passo 10.4): i testi
    sulla privacy di Siri (data-privacy="siri", che il foglio «Privacy» ripete) devono continuare a dirlo."""
    page = (APP_DIR / "index.html").read_text(encoding="utf-8")
    found = re.findall(r'<p\b[^>]*\bdata-privacy="siri"[^>]*>(.*?)</p>', page, re.DOTALL)
    text = re.sub(r"<[^>]+>", " ", " ".join(found))
    if not (re.search(r"\bcondividi\b", text) and re.search(r"\bserver\b", text)):
        return "In index.html il testo sulla privacy di Siri non dice che cosa succede a quello che si condivide (docs/condividi.md)."
    return None


class Folds(HTMLParser):
    """Le righe che si aprono (<details>) di una pagina: quello che dice ognuna, e gli id di quello che c'è dentro."""

    VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "use", "wbr"}

    def __init__(self) -> None:
        super().__init__()
        self.open: list[str] = []  # gli elementi aperti, dal più esterno
        self.rows: list[dict] = []  # una riga per <details>: { line, classes, text, ids }

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if tag == "details":
            self.rows.append({"line": self.getpos()[0], "classes": (values.get("class") or "").split(), "text": "", "ids": []})
        elif "details" in self.open and values.get("id"):
            self.rows[-1]["ids"].append(values["id"])
        if tag not in self.VOID:
            self.open.append(tag)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        pass  # le forme delle icone: <path …/>

    def handle_endtag(self, tag: str) -> None:
        if tag in self.open:
            while self.open.pop() != tag:
                pass

    def handle_data(self, data: str) -> None:
        if "summary" in self.open:
            self.rows[-1]["text"] += data


def check_folds() -> str | None:
    """Nei fogli lunghi il resto si apre toccando una riga (P-020, passo 20.1): la riga dice sempre che cosa c'è dentro, e
    quello che si accetta o si conferma (un consenso, una domanda prima di cancellare) non ci sta mai dentro."""
    page = Folds()
    page.feed((APP_DIR / "index.html").read_text(encoding="utf-8"))
    for row in page.rows:
        if "steps" not in row["classes"]:
            continue  # «Completate» si apre da sempre, e la sua domanda arriva toccando un pulsante lì dentro
        if len(row["text"].split()) < 2:
            return f"index.html, riga {row['line']}: la riga da aprire non dice che cosa c'è dentro (docs/impostazioni.md)."
        hidden = [name for name in row["ids"] if re.search(r"consent|confirm|question", name)]
        if hidden:
            return (
                f"index.html, riga {row['line']}: quello che si accetta o si conferma non può stare in una riga da aprire: "
                + ", ".join(hidden) + " (docs/impostazioni.md)."
            )
    return None


def app_files() -> list[tuple[str, str]]:
    """Le righe di APP_FILES in sw.js: il nome di ogni file, senza «./», e la sua impronta."""
    script = (APP_DIR / "sw.js").read_text(encoding="utf-8")
    block = re.search(r"^const APP_FILES = \{(.*?)^\};", script, re.MULTILINE | re.DOTALL)
    return re.findall(r"^\s*'\./([^']*)': '([^']*)'", block.group(1), re.MULTILINE) if block else []


def check_app_files() -> str | None:
    """I file che l'app tiene sul dispositivo (APP_FILES di sw.js): ci sono tutti quelli che index.html e il manifest
    caricano, esistono, e nessuno è ripetuto. Con un nome sbagliato la versione nuova non si installa, su nessun
    dispositivo; con uno che manca, senza rete l'app si apre a metà."""
    kept = [name for name, _ in app_files()]
    if not kept:
        return "APP_FILES non trovato in sw.js"
    page = (APP_DIR / "index.html").read_text(encoding="utf-8")
    used = re.findall(r'<(?:script|link|img)\b[^>]*?\s(?:src|href)="([^"]+)"', re.sub(r"<!--.*?-->", "", page, flags=re.DOTALL))
    manifest = json.loads((APP_DIR / "manifest.webmanifest").read_text(encoding="utf-8"))
    for owner in [manifest, *manifest.get("shortcuts", [])]:
        used += [icon["src"] for icon in owner.get("icons", [])]
    local = {name.removeprefix("./") for name in used if not re.match(r"[a-z]+:|//|#", name)}
    report = [f"  {name}: manca da APP_FILES" for name in sorted(local - set(kept))]
    report += [f"  {name}: non esiste" for name in sorted(set(kept)) if not (APP_DIR / name).is_file()]
    report += [f"  {name}: è ripetuto" for name in sorted(set(kept)) if kept.count(name) > 1]
    if report:
        return "APP_FILES di sw.js e i file dell'app non vanno d'accordo:\n" + "\n".join(report)
    return None


def check_prints() -> str | None:
    """Le impronte in APP_FILES di sw.js sono quelle dei file. Con un'impronta vecchia un dispositivo non vedrebbe che il file
    è cambiato, e terrebbe quello di prima: due versioni insieme."""
    wrong = []
    for name, found in app_files():
        content = (APP_DIR / name).read_bytes()
        if not name.endswith((".png", ".webp")):
            content = content.replace(b"\r\n", b"\n")  # su Windows Git può dare ai testi i suoi a capo, che sul sito non ci sono
        if found != "sha256-" + base64.b64encode(hashlib.sha256(content).digest()).decode():
            wrong.append(f"  {name}")
    if wrong:
        return "Impronte da rifare in sw.js, con «node .github/scripts/versione.mjs»:\n" + "\n".join(wrong)
    return None


# Pulsanti che la guida nomina e che non sono di Aura: quelli di Safari e delle altre app
GUIDE_FOREIGN = {"Condividi", "Aggiungi alla schermata Home"}
# Le parti della guida stessa che una voce può nominare: stanno in js/ui-guide.js
GUIDE_OWN = {"Novità"}


def check_guide() -> str | None:
    """La guida «Che cosa sa fare Aura» (P-017, passo 17.1; js/guide.js) racconta l'app com'è: i pulsanti e i nomi che cita,
    scritti «Così», sono tra i testi di index.html o di un altro file js (le parti della guida, in js/ui-guide.js); ogni
    «Mostrami» ha il suo posto in app.js, che non ne ha altri; e ogni argomento ha la sua icona. Se un pulsante cambia nome,
    la guida cambia con lui."""
    def plain(text: str) -> str:
        return re.sub(r"\s+", " ", html.unescape(text.replace("\\'", "'")))

    guide = re.sub(r"/\*.*?\*/|^\s*//.*?$", "", (APP_DIR / "js" / "guide.js").read_text(encoding="utf-8"), flags=re.MULTILINE | re.DOTALL)
    page = re.sub(r"<!--.*?-->", "", (APP_DIR / "index.html").read_text(encoding="utf-8"), flags=re.DOTALL)
    others = [path for path in sorted((APP_DIR / "js").glob("*.js")) if path.name not in ("guide.js", "ui-guide.js")]
    texts = " ".join(plain(text) for text in [page, *(path.read_text(encoding="utf-8") for path in others)])
    own = plain((APP_DIR / "js" / "ui-guide.js").read_text(encoding="utf-8"))
    names = set(re.findall(r"«([A-ZÀ-Ý][^»]*)»", plain(guide))) - GUIDE_FOREIGN
    report = [f"  «{name}»: nessun pulsante o testo dell'app si chiama così" for name in sorted(names)
              if not re.search(r"[>'\"`] ?" + re.escape(name) + r" ?[<'\"`]", own if name in GUIDE_OWN else texts)]
    app = (APP_DIR / "js" / "app.js").read_text(encoding="utf-8")
    block = re.search(r"^  const guidePlaces = \{(.*?)^  \};", app, re.MULTILINE | re.DOTALL)
    places = set(re.findall(r"^    (\w+): ", block.group(1), re.MULTILINE)) if block else set()
    wanted = set(re.findall(r"\bgo: '(\w+)'", guide))
    report += [f"  go: '{name}' non è tra i guidePlaces di app.js" for name in sorted(wanted - places)]
    report += [f"  {name}: è tra i guidePlaces di app.js, ma nessuna voce ci porta" for name in sorted(places - wanted)]
    report += [f"  icon: '{name}' non è tra i simboli di index.html" for name in sorted(set(re.findall(r"\bicon: '([\w-]+)'", guide)))
               if f'<symbol id="i-{name}"' not in page]
    if report:
        return "La guida (js/guide.js) dice cose che nell'app non ci sono (docs/guida.md):\n" + "\n".join(report)
    return None


def check_lists() -> str | None:
    """Gli elenchi si annunciano come elenchi anche con VoiceOver: senza i pallini (list-style: none) Safari smette di dirlo,
    e di dire quante voci ci sono. Lo rimette role="list", su ogni <ul> e <ol> di index.html e su quelli creati dagli script
    (docs/accessibilita.md, «Il lettore dello schermo»)."""
    page = re.sub(r"<!--.*?-->", "", (APP_DIR / "index.html").read_text(encoding="utf-8"), flags=re.DOTALL)
    report = ["  index.html: " + tag for tag in re.findall(r"<(?:ul|ol)\b[^>]*>", page) if 'role="list"' not in tag]
    for path in sorted((APP_DIR / "js").glob("*.js")):
        lines = path.read_text(encoding="utf-8").splitlines()
        for number, line in enumerate(lines, 1):
            made = re.search(r"(\w+) = document\.createElement\('(?:ul|ol)'\)", line)
            if made and f"{made.group(1)}.setAttribute('role', 'list');" not in "\n".join(lines[number:number + 3]):
                report.append(f"  js/{path.name}:{number}: {line.strip()}")
    if report:
        return 'Questi elenchi non hanno role="list":\n' + "\n".join(report)
    return None


# I colori che un tema a contrasto elevato può usare: quelli di sistema, più quello del testo intorno
SYSTEM_COLORS = {"canvas", "canvastext", "buttontext", "buttonface", "graytext", "highlight", "highlighttext", "mark", "marktext", "inherit", "none", "0"}


def check_contrast() -> str | None:
    """css/contrast.css vale solo con i temi a contrasto elevato di Windows (il suo <link> ha media="(forced-colors: active)"):
    senza, i suoi bordi e i suoi colori comparirebbero a tutti. E lì i colori li sceglie chi usa il computer: il foglio usa
    solo quelli di sistema, mai uno di Aura (docs/accessibilita.md)."""
    page = re.sub(r"<!--.*?-->", "", (APP_DIR / "index.html").read_text(encoding="utf-8"), flags=re.DOTALL)
    link = re.search(r'<link\b[^>]*\bhref="css/contrast\.css"[^>]*>', page)
    if not link or 'media="(forced-colors: active)"' not in link.group(0):
        return 'In index.html il <link> di css/contrast.css deve avere media="(forced-colors: active)"'
    css = re.sub(r"/\*.*?\*/", "", (APP_DIR / "css" / "contrast.css").read_text(encoding="utf-8"), flags=re.DOTALL)
    report = []
    for name, value in re.findall(r"([\w-]*(?:color|background|border|outline|shadow|stroke|fill))\s*:\s*([^;}]+)", css):
        words = re.findall(r"#[\da-f]+|[a-z-]+\(|[a-z][a-z-]*|(?<![\w.])0(?![\w.])", value.replace("!important", "").lower())
        if any(word not in SYSTEM_COLORS and word not in ("px", "solid", "dashed") for word in words):
            report.append(f"  {name}: {value.strip()}")
    if report:
        return "In css/contrast.css questi colori non sono di sistema:\n" + "\n".join(report)
    return None


def check_more_contrast() -> str | None:
    """«Aumenta contrasto» (@media (prefers-contrast: more) in css/style.css) cambia le stesse variabili nel tema chiaro e in
    quello scuro. Una dimenticata in un tema resterebbe tenue lì, e nessuno se ne accorgerebbe: chi prova l'app quasi mai ha
    acceso «Aumenta contrasto». Ogni variabile deve anche esistere tra i colori di sempre: un nome sbagliato non cambia niente."""
    css = re.sub(r"/\*.*?\*/", "", (APP_DIR / "css" / "style.css").read_text(encoding="utf-8"), flags=re.DOTALL)
    found = re.search(r"@media \(prefers-contrast: more\) \{(.*?)\n\}", css, re.DOTALL)
    if not found:
        return "In css/style.css manca il blocco @media (prefers-contrast: more)"
    themes = [re.search(rf"^  {re.escape(name)} \{{(.*?)\n  \}}", found.group(1), re.DOTALL | re.MULTILINE)
              for name in (":root", ':root[data-theme="dark"]')]
    if not all(themes):
        return "In @media (prefers-contrast: more) servono i colori dei due temi, :root e :root[data-theme=\"dark\"]"
    light, dark = (set(re.findall(r"(--[\w-]+)\s*:", theme.group(1))) for theme in themes)
    if light != dark:
        return "In @media (prefers-contrast: more) queste variabili ci sono in un tema solo: " + ", ".join(sorted(light ^ dark))
    unknown = light - set(re.findall(r"(--[\w-]+)\s*:", css.replace(found.group(0), "")))
    if unknown:
        return "In @media (prefers-contrast: more) queste variabili non esistono: " + ", ".join(sorted(unknown))
    return None


def main() -> int:
    if not (APP_DIR / "tests" / "index.html").is_file():
        print(f"Pagina di test non trovata: {APP_DIR / 'tests' / 'index.html'}", file=sys.stderr)
        return 1

    for problem in (check_versions(), check_font_sizes(), check_wide_layout(), check_privacy_words(), check_privacy_shared(), check_folds(),
                    check_app_files(), check_prints(), check_guide(), check_lists(), check_contrast(), check_more_contrast()):
        if problem:
            print(problem, file=sys.stderr)
            return 1

    try:
        chrome = find_chrome()
    except RuntimeError as error:
        print(str(error), file=sys.stderr)
        return 1

    version_result = subprocess.run([chrome, "--version"], check=True, capture_output=True, text=True)
    chrome_version = version_result.stdout.strip()

    handler = functools.partial(QuietHandler, directory=str(APP_DIR))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        server_thread = threading.Thread(target=server.serve_forever, daemon=True)
        server_thread.start()
        url = f"http://127.0.0.1:{server.server_address[1]}{TEST_PAGE}"
        profile_dir = tempfile.mkdtemp(prefix="aura-tasks-chrome-")
        command = [
            chrome,
            "--headless=new",
            "--disable-gpu",
            "--disable-dev-shm-usage",
            "--disable-background-networking",
            "--disable-extensions",
            "--no-first-run",
            "--no-default-browser-check",
            f"--user-data-dir={profile_dir}",
            # Senza questo, --dump-dom stampa la pagina appena caricata: i test che aspettano (quelli della voce nella
            # pagina) non sarebbero ancora finiti. Così Chrome scorre fino a 60 secondi di tempo virtuale, che passa
            # subito quando la pagina non ha niente da fare.
            "--virtual-time-budget=60000",
            "--dump-dom",
            url,
        ]
        try:
            result = subprocess.run(command, capture_output=True, text=True, timeout=TIMEOUT_SECONDS, check=False)
        except subprocess.TimeoutExpired:
            print(f"Chrome non ha completato i test entro {TIMEOUT_SECONDS} secondi", file=sys.stderr)
            return 1
        finally:
            server.shutdown()
            server_thread.join(timeout=5)
            shutil.rmtree(profile_dir, ignore_errors=True)

    if result.returncode != 0:
        print(result.stderr, file=sys.stderr)
        print(result.stdout)
        return result.returncode or 1

    title_match = re.search(r"<title>(.*?)</title>", result.stdout, re.IGNORECASE | re.DOTALL)
    summary_match = re.search(r'<p[^>]*id="summary"[^>]*>(.*?)</p>', result.stdout, re.IGNORECASE | re.DOTALL)
    title = html.unescape(title_match.group(1)).strip() if title_match else ""
    summary = html.unescape(re.sub(r"<[^>]+>", "", summary_match.group(1))).strip() if summary_match else ""

    summary_match = re.fullmatch(r"Tutti i (?P<count>[0-9]+) test superati", summary)
    if not title.startswith("PASS") or not summary_match:
        print(f"Esito browser inatteso: titolo={title!r}, riepilogo={summary!r}", file=sys.stderr)
        print(result.stdout)
        if result.stderr:
            print(result.stderr, file=sys.stderr)
        return 1

    test_count = int(summary_match.group("count"))
    if test_count < MIN_EXPECTED_TESTS:
        print(
            f"Numero di test frontend insufficiente: {test_count} superati, "
            f"minimo richiesto {MIN_EXPECTED_TESTS}. "
            "Se sono stati aggiunti test, aggiorna MIN_EXPECTED_TESTS.",
            file=sys.stderr,
        )
        return 1

    print(f"{summary} — {chrome_version}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
