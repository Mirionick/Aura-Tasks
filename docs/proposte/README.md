# Proposte

Una proposta è il testo con cui si chiede di cambiare il prodotto o il modo di lavorare, prima di farlo. Serve per gli interventi di **livello A**, il cui percorso comincia proprio da una proposta: i livelli sono definiti in [AGENTS.md](../../AGENTS.md).

## Il formato «P-xxx vN»

- **P-xxx** è il numero della proposta: progressivo, a tre cifre, mai riusato (P-001, P-002…).
- **vN** è la versione del testo. La prima stesura è la v1; ogni revisione che cambia il testo dà la versione successiva (v2, v3…).

«P-001 v2» è quindi la seconda versione della proposta numero 1. Quando si cita una proposta si scrive sempre anche la versione: quella approvata è una versione precisa, non «l'ultima».

## Le tre parti: proposta, revisione, decisione

Ogni proposta è un file `P-xxx.md` in questa cartella, con tre parti nell'ordine in cui avvengono:

1. **Proposta**: che cosa si vuole cambiare e perché, che cosa tocca (dati, server, sicurezza, comportamento) e che cosa resta fuori.
2. **Revisione**: le osservazioni di chi la rivede. Se il testo cambia, la proposta sale di versione e le osservazioni accolte entrano nel nuovo testo.
3. **Decisione**: l'esito, con la data e la versione a cui si riferisce. Una proposta approvata si registra in [decisioni.md](../decisioni.md), sezione 1.

Chi rivede e chi decide è scritto nel percorso del livello A, in [AGENTS.md](../../AGENTS.md).

Lo scheletro di un file:

```markdown
# P-xxx vN — Titolo

## Proposta

## Revisione

## Decisione
```

## Proposte presenti

- [P-002 v3 — Finire l'app del telefono](P-002.md)
- [P-003 v3 — Agenda a calendario, Motivazione che motiva, animazioni](P-003.md)
- [P-004 v3 — Negozio e musica nel focus](P-004.md)
- [P-005 v3 — Attività che si ripetono e scorrimento sulle card](P-005.md)
- [P-006 v2 — Connettore per Claude: «Aggiungi ad Aura»](P-006.md)
- [P-007 v2 — Aura sul computer](P-007.md)
- [P-008 v4 — Aura organizza la giornata](P-008.md)
- [P-009 v5 — I passi di un'attività e «Dividi in passi»](P-009.md)
- [P-010 v8 — Le note di un'attività, «Cerca» e «Condividi ad Aura»](P-010.md)
- [P-011 v6 — Aura capisce come parli](P-011.md)
- [P-012 v6 — Aura perfetta: il giro completo](P-012.md)
- [P-013 v6 — Le liste, la pausa e la settimana](P-013.md)
- [P-014 v5 — Meno tocchi: rimandare, rimettersi in pari, ricordare](P-014.md)
- [P-015 v5 — Niente si perde: bozze, attività da pianificare, «Invia»](P-015.md)
- [P-016 v5 — La spesa e le liste da spuntare](P-016.md)
- [P-017 v4 — «Che cosa sa fare Aura»: la guida, le domande, le novità](P-017.md)
- [P-018 v5 — Le feste: il tuo anno e la vacanza](P-018.md)
- [P-019 v4 — Tutto acceso, subito aperto, niente perso](P-019.md)
- [P-020 v4 — A colpo d'occhio, e più attività insieme](P-020.md)
- [P-021 v4 — Entro quando, e ripetizioni che finiscono](P-021.md)
- [P-022 v1 — Aura risponde da sola](P-022.md)

**P-001 v2**, il protocollo di lavoro tra gli agenti, è stata approvata prima che esistesse questa cartella: la sua approvazione è in [decisioni.md](../decisioni.md) e ciò che stabilisce è in [AGENTS.md](../../AGENTS.md).
