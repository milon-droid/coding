"""Готовит маленькое обновление: что взять из уже установленного приложения, а что скачать.

python3 scripts/update.py <новый.apk> <номер сборки> <версия> <что нового> [папка, по умолчанию ../updates]

Для каждой прошлой версии из updates/base делает файл с разницей и пишет updates/latest.json.
Сами старые APK не нужны: в updates/base лежит только их опись. Подпись проверяет Android.
"""
import gzip, hashlib, json, pathlib, struct, sys, zipfile

KEEP = 6  # с такого числа прошлых версий можно обновиться напрямую


def index(path):
    """Опись APK: для каждого файла внутри — где он лежит и его отпечаток, с заголовком и без."""
    b = pathlib.Path(path).read_bytes(); rows = []; abi = set()
    with zipfile.ZipFile(path) as z:
        for i in z.infolist():
            o = i.header_offset; n, e = struct.unpack('<HH', b[o + 26:o + 30]); s = o + 30 + n + e; end = s + i.compress_size
            rows.append([o, s, end, hashlib.sha256(b[o:end]).hexdigest()[:32], hashlib.sha256(b[s:end]).hexdigest()[:32]])
            if i.filename.startswith('lib/'): abi.add(i.filename.split('/')[1])
    return b, {'sha': hashlib.sha256(b).hexdigest(), 'size': len(b), 'abi': sorted(abi), 'rows': sorted(rows)}


def patch(base, b, new):
    """Команды: 0 — взять кусок старого файла, 1 — взять присланное, 2 — конец."""
    whole = {r[3]: (r[0], r[2] - r[0]) for r in base['rows']}; data = {r[4]: (r[1], r[2] - r[1]) for r in base['rows']}; ops = []; at = 0
    def copy(o, n):
        if n and ops and ops[-1][0] == 0 and ops[-1][1] + ops[-1][2] == o: ops[-1][2] += n
        elif n: ops.append([0, o, n])
    def lit(x):
        if x and ops and ops[-1][0] == 1: ops[-1][1] += x
        elif x: ops.append([1, bytearray(x)])
    for o, s, end, h, d in new['rows']:
        lit(b[at:o])
        if h in whole: copy(*whole[h])
        else:
            lit(b[o:s])
            if d in data: copy(*data[d])
            else: lit(b[s:end])
        at = end
    lit(b[at:]); out = bytearray(b'TRL1')
    for x in ops: out += struct.pack('>Bqq', 0, x[1], x[2]) if x[0] == 0 else struct.pack('>Bi', 1, len(x[1])) + x[1]
    return gzip.compress(bytes(out + b'\x02'), 9, mtime=0)


def main(apk, code, version, text, folder=None):
    root = pathlib.Path(folder) if folder else pathlib.Path(__file__).resolve().parents[2] / 'updates'
    (root / 'base').mkdir(parents=True, exist_ok=True); code = int(code); b, new = index(apk); new |= {'code': code, 'version': version}
    latest = root / 'latest.json'; old = json.loads(latest.read_text()) if latest.exists() else {}
    ways = old['from'] if old.get('code') == code else {}  # вторая сборка той же версии, для другого процессора
    bases = sorted((json.loads(gzip.decompress(f.read_bytes())) for f in (root / 'base').glob('*.gz')), key=lambda x: -x['code'])
    for x in [x for x in bases if x['abi'] == new['abi'] and x['code'] < code][:KEEP]:
        p = patch(x, b, new); name = f"{code}-{x['sha'][:12]}.bin"; (root / name).write_bytes(p)
        ways[x['sha']] = {'file': name, 'size': len(p), 'sha': hashlib.sha256(p).hexdigest(), 'apk': new['sha'], 'full': new['size']}; print(x['version'], '→', version, round(len(p) / 1e6, 2), 'МБ')
    (root / 'base' / f"{code}-{new['sha'][:12]}.gz").write_bytes(gzip.compress(json.dumps(new, separators=(',', ':')).encode(), 9, mtime=0))
    latest.write_text(json.dumps({'code': code, 'version': version, 'text': text, **({'ai': old['ai']} if old.get('ai') else {}), 'from': ways}, ensure_ascii=False, indent=1) + '\n')
    for f in root.glob('*.bin'):
        if f.name not in {w['file'] for w in ways.values()}: f.unlink()


if __name__ == '__main__': main(*sys.argv[1:])
