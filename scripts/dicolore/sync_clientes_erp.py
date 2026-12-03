"""
Clientes DiColore direto do ERP -> MPZ (sem Google Sheets e sem navegador).

Lê a view public.dw_cliente existente no ERP (inclui frete_codigo
0 = CIF / 1 = FOB), mais a transportadora de redespacho (ve001a.cliredcod) e o frete de
redespacho (ve001a.cliredfre), e envia ao MPZ só os clientes novos ou alterados.
O envio ERP sincroniza cadastros; não cria nem modifica senhas de acesso.

Uso:
    python sync_clientes_erp.py              # uma vez
    python sync_clientes_erp.py --monitorar  # a cada 3 min (MONITOR_INTERVALO_CLIENTES_ERP)
    python sync_clientes_erp.py --dry-run    # só mostra, não envia
    python sync_clientes_erp.py --tudo       # reenvia todos os clientes
"""
import argparse
import ast
import hashlib
import json
import os
import sys
import time
from datetime import datetime, date
from decimal import Decimal
from pathlib import Path

import psycopg2
import psycopg2.extras
import requests

_BASE = Path(__file__).resolve().parent
ARQUIVOS_ENV = (_BASE / "dicolore.env", _BASE / ".env",
                _BASE / "importacao" / "importacao.env", _BASE / "importacao.env")
ESTADO = _BASE / "estado_clientes_erp.json"


def _carregar_env(arq):
    try:
        with open(arq, encoding="utf-8-sig") as f:
            for linha in f:
                linha = linha.strip()
                if not linha or linha.startswith("#") or "=" not in linha:
                    continue
                k, v = linha.split("=", 1)
                k = k.strip(); v = v.strip().strip('"').strip("'")
                if k and not os.environ.get(k):
                    os.environ[k] = v
    except (FileNotFoundError, UnicodeDecodeError):
        pass


for _arq in ARQUIVOS_ENV:
    _carregar_env(_arq)


def _env(*nomes, padrao=None):
    for n in nomes:
        v = os.environ.get(n)
        if v:
            return v
    return padrao


DB = dict(
    host=_env("ERP_DB_HOST", "PG_HOST", padrao="localhost"),
    port=int(_env("ERP_DB_PORT", "PG_PORT", padrao="5432")),
    dbname=_env("ERP_DB_NAME", "PG_DB"),
    user=_env("ERP_DB_USER", "PG_USER"),
    password=_env("ERP_DB_PASS", "PG_PASS"),
    connect_timeout=15,
    options="-c default_transaction_read_only=on -c statement_timeout=120000 -c lock_timeout=5000",
)
def _url_api():
    configurada = _env("MPZ_CLIENTES_API_URL")
    if configurada:
        return configurada
    # Reutiliza o destino do monitor instalado, sem executar seu código.
    for nome in ("sync_estoque_erp.py", "sync_dicolore_financeiro_v5.py"):
        try:
            arvore = ast.parse((_BASE / nome).read_text(encoding="utf-8-sig"))
            for node in arvore.body:
                if isinstance(node, ast.Assign) and any(
                    isinstance(target, ast.Name) and target.id == "API_URL"
                    for target in node.targets
                ) and isinstance(node.value, ast.Constant) and isinstance(node.value.value, str):
                    return node.value.value.rsplit("/", 1)[0] + "/sync-customers"
        except (OSError, SyntaxError):
            continue
    return None


API_URL = _url_api()
SYNC_TOKEN = _env("TITLES_SYNC_TOKEN", "MPZ_SYNC_TOKEN")
STORE_SLUG = _env("STORE_SLUG", padrao="dicolore")
VIEW = "public.dw_cliente"
VIEW_LOCAL = "public.vw_mpz_clientes"  # traz cidade (ve026.cidnom) e UF (cliest) em texto
# Transportadora de redespacho do cliente (ve001a.cliredcod); a dw_cliente não traz este campo.
SQL_REDESPACHO = "SELECT clicod::text AS clicod, clicodext::text AS clicodext, cliredcod::text AS cliredcod FROM ve001a"
CAMPO_REDESPACHO = "transportadora_redespacho_codigo"
# Frete de redespacho do cliente (ve001a.cliredfre); lido à parte para não derrubar a leitura da transportadora.
SQL_FRETE_REDESPACHO = "SELECT clicod::text AS clicod, clicodext::text AS clicodext, cliredfre::text AS cliredfre FROM ve001a"
CAMPO_FRETE_REDESPACHO = "frete_redespacho_codigo"
INTERVALO = int(_env("MONITOR_INTERVALO_CLIENTES_ERP", padrao="180"))
LOTE = 250
TENTATIVAS = 3


def log(msg):
    print(f"[{datetime.now():%d/%m %H:%M:%S}] [clientes-erp] {msg}", flush=True)


def _txt(v):
    if v is None:
        return ""
    if isinstance(v, (date, datetime)):
        return v.isoformat()[:10]
    if isinstance(v, Decimal):
        return format(v, "f")
    return str(v).strip()


def ler_clientes():
    with psycopg2.connect(**DB) as con, con.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
        cur.execute(f"SELECT * FROM {VIEW}")
        clientes = [_codigo_oficial({k: _txt(v) for k, v in r.items()}) for r in cur.fetchall()]
        try:
            cur.execute(f"SELECT codigo, cidade, uf FROM {VIEW_LOCAL}")
            locais = {_txt(r.get("codigo")): (_txt(r.get("cidade")), _txt(r.get("uf"))) for r in cur.fetchall()}
        except Exception:
            con.rollback()
            log(f"Aviso: {VIEW_LOCAL} indisponível; cidade/UF serão resolvidas pelo CEP.")
            locais = {}
        try:
            cur.execute(SQL_REDESPACHO)
            redespachos = _mapa_redespacho(cur.fetchall())
        except Exception:
            con.rollback()
            log("Aviso: sem leitura de ve001a.cliredcod; redespacho não será alterado no MPZ.")
            redespachos = None
        try:
            cur.execute(SQL_FRETE_REDESPACHO)
            fretes = _mapa_frete_redespacho(cur.fetchall())
        except Exception:
            con.rollback()
            log("Aviso: sem leitura de ve001a.cliredfre; frete de redespacho não será alterado no MPZ.")
            fretes = None
    return [_com_frete_redespacho(_com_redespacho(_com_localidade(c, locais), redespachos), fretes) for c in clientes]


def _mapa_frete_redespacho(linhas):
    # Código do ERP sem conversão ("0" é valor válido); clicod tem prioridade sobre clicodext.
    mapa = {}
    for chave in ("clicodext", "clicod"):
        for r in linhas:
            cod = _txt(r.get(chave))
            if cod:
                mapa[cod] = _txt(r.get("cliredfre"))
    return mapa


def _com_frete_redespacho(r, fretes):
    # None = leitura indisponível: campo fica fora do envio e o MPZ preserva o valor atual.
    if fretes is None or r.get(CAMPO_FRETE_REDESPACHO):
        return r
    cod = r.get("codigo_importacao", "")
    r[CAMPO_FRETE_REDESPACHO] = fretes[cod] if cod in fretes else fretes.get(r.get("codigo", ""), "")
    return r


def _mapa_redespacho(linhas):
    # Código interno (clicod) tem prioridade sobre o código externo (clicodext).
    mapa = {}
    for chave in ("clicodext", "clicod"):
        for r in linhas:
            cod = _txt(r.get(chave))
            if cod:
                red = _txt(r.get("cliredcod"))
                mapa[cod] = "" if red == "0" else red
    return mapa


def _com_redespacho(r, redespachos):
    # None = leitura indisponível: campo fica fora do envio e o MPZ preserva o valor atual.
    if redespachos is None or r.get(CAMPO_REDESPACHO):
        return r
    r[CAMPO_REDESPACHO] = redespachos.get(r.get("codigo_importacao", "")) or redespachos.get(r.get("codigo", ""), "")
    return r


def _com_localidade(r, locais):
    # Cidade/UF em texto do ERP; a dw_cliente só traz códigos IBGE.
    for chave in (r.get("codigo", ""), r.get("codigo_importacao", "")):
        cidade, uf = locais.get(chave, ("", ""))
        if cidade or uf:
            if cidade and not r.get("endereco_cidade"):
                r["endereco_cidade"] = cidade
            if uf and not r.get("endereco_uf"):
                r["endereco_uf"] = uf.upper()[:2]
            break
    return r


def _codigo_oficial(r):
    # O código de cliente correto do ERP é codigo_importacao (numérico).
    # Registros sem codigo_importacao numérico não são clientes cadastrados: ficam de fora.
    cod = r.get("codigo_importacao", "")
    r["codigo"] = cod if cod.isdigit() else ""
    return r


def _hash(r):
    return hashlib.md5(json.dumps(r, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def carregar_estado():
    try:
        return json.loads(ESTADO.read_text(encoding="utf-8"))
    except Exception:
        return {}


def salvar_estado(e):
    tmp = ESTADO.with_suffix(".tmp")
    tmp.write_text(json.dumps(e), encoding="utf-8")
    tmp.replace(ESTADO)


def enviar(rows):
    for tentativa in range(1, TENTATIVAS + 1):
        try:
            r = requests.post(API_URL, data=json.dumps({"store_slug": STORE_SLUG, "rows": rows}),
                              headers={"x-sync-token": SYNC_TOKEN, "Content-Type": "application/json"},
                              timeout=(15, 140))
        except (requests.Timeout, requests.ConnectionError):
            if tentativa == TENTATIVAS:
                raise RuntimeError("MPZ indisponível após 3 tentativas; lote não confirmado.") from None
            log(f"Falha de conexão; nova tentativa {tentativa + 1}/{TENTATIVAS}.")
            time.sleep(2 ** tentativa)
            continue
        if r.status_code in (408, 429, 500, 502, 503, 504):
            if tentativa == TENTATIVAS:
                raise RuntimeError(f"HTTP {r.status_code} após 3 tentativas; lote não confirmado.")
            log(f"HTTP {r.status_code}; nova tentativa {tentativa + 1}/{TENTATIVAS}.")
            time.sleep(2 ** tentativa)
            continue
        if r.status_code != 200:
            raise RuntimeError(f"HTTP {r.status_code}; lote não confirmado. Confira a configuração do monitor.")
        try:
            resultado = r.json()
        except ValueError:
            raise RuntimeError("Resposta inválida do MPZ; lote não confirmado.") from None
        if not isinstance(resultado, dict) or resultado.get("success") is not True:
            raise RuntimeError("MPZ não confirmou o envio; lote não confirmado.")
        return resultado


def ciclo(dry_run=False, tudo=False):
    clientes = ler_clientes()
    estado = {} if tudo else carregar_estado()
    novos = {}
    mudados = []
    for c in clientes:
        cod = c.get("codigo", "")
        if not cod:
            continue
        h = _hash(c)
        novos[cod] = h
        if estado.get(cod) != h:
            mudados.append(c)
    log(f"ERP: {len(clientes)} clientes na view; {len(mudados)} novos/alterados.")
    if not mudados:
        return
    if dry_run:
        for c in mudados[:20]:
            log(f"  {c.get('codigo')} {c.get('razao_social')} frete={c.get('frete_codigo')} vend={c.get('vendedor_codigo')}")
        return
    total_lotes = (len(mudados) + LOTE - 1) // LOTE
    for i in range(0, len(mudados), LOTE):
        lote = mudados[i:i + LOTE]
        log(f"Lote {i // LOTE + 1}/{total_lotes} ({len(lote)} clientes): enviando...")
        inicio = time.monotonic()
        res = enviar(lote)
        log(f"Lote {i // LOTE + 1}/{total_lotes}: {res.get('created', 0)} criados, {res.get('updated', 0)} atualizados, "
            f"{res.get('skipped', 0)} sem mudança, {res.get('errors', 0)} erros "
            f"({time.monotonic() - inicio:.1f}s).")
        for e in res.get("error_samples") or []:
            log(f"  erro {e.get('codigo')}: {e.get('erro')}")
        erros = {str(c) for c in (res.get("error_codes") or [])}
        if res.get("errors", 0) and not erros:
            # Compatibilidade: amostras antigas não contêm necessariamente todos os erros.
            erros = {c["codigo"] for c in lote}
        # Confirma o lote no estado (clientes com erro serão reenviados no próximo ciclo)
        for c in lote:
            if c["codigo"] not in erros:
                estado[c["codigo"]] = novos[c["codigo"]]
            else:
                estado.pop(c["codigo"], None)
        salvar_estado(estado)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--monitorar", action="store_true")
    p.add_argument("--dry-run", action="store_true")
    p.add_argument("--tudo", action="store_true")
    a = p.parse_args()
    if not API_URL and not a.dry_run:
        log("Destino MPZ não encontrado. Mantenha o monitor de estoque ou financeiro nesta pasta, ou configure MPZ_CLIENTES_API_URL.")
        sys.exit(1)
    if not SYNC_TOKEN:
        log("TITLES_SYNC_TOKEN não encontrado. Procurado em: " + ", ".join(str(x) for x in ARQUIVOS_ENV))
        sys.exit(1)
    if not a.monitorar:
        ciclo(a.dry_run, a.tudo)
        return
    log(f"Monitorando {VIEW} a cada {INTERVALO}s.")
    primeiro = True
    while True:
        inicio = time.time()
        try:
            ciclo(a.dry_run, a.tudo and primeiro)
        except Exception as e:
            log(f"ERRO: {e}")
        primeiro = False
        log(f"Próximo ciclo em {INTERVALO}s.")
        time.sleep(max(30, INTERVALO - (time.time() - inicio)))


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
