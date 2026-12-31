"""Магазинные товары: python goods.py <en.openfoodfacts.org.products.csv.gz> <codes.txt: товары мировых марок> <куда>.
Пишет goods.tsv: код, название, марка, граммы упаковки, ккал, белки, жиры, углеводы, прочие написания."""
import csv, html, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
CIS = re.compile("kazakhstan|russia|kyrgyz|uzbek|belarus|ukraine|armenia|azerbaijan|:georgia|moldova|tajik|turkmen")
FAR = re.compile("bulgaria|serbia|macedonia|montenegro|bosnia|mongolia")
RU = re.compile("[а-яёәғқңөұүһі]", re.I)


def clean(s): return re.sub(r"\s+", " ", html.unescape(html.unescape(s or "")).replace("|", "/").replace("\t", " ")).strip(" \"',.;-–«»*")


def num(s):
    try: return float(s)
    except (TypeError, ValueError): return None


def grams(q):
    """«2 x 41 г» → 82; порцией считаем одну упаковку."""
    q = (q or "").lower().replace(",", ".").replace("х", "x").replace("×", "x").replace("*", "x")
    m = re.search(r"(?:(\d+)\s*x\s*)?(\d+(?:\.\d+)?)\s*(кг|kg|гр?|g|мл|ml|литр|л|l|cl)", q)
    if not m: return None
    v = float(m[2]) * {"кг": 1000, "kg": 1000, "л": 1000, "литр": 1000, "l": 1000, "cl": 10}.get(m[3], 1) * int(m[1] or 1)
    return round(v) if 3 <= v <= 5000 else None


def macro(r):
    p, f, c = (num(r.get(k)) for k in ("p", "f", "c")); k = num(r.get("k"))
    if k is None and num(r.get("kj")) is not None: k = num(r["kj"]) / 4.184
    if None in (p, f, c) or min(p, f, c) < 0 or p + f + c > 101: return None
    x = 4 * p + 9 * f + 4 * c
    if k is None or k > 920: return None
    soft = re.search("alcohol|beer|wine|vodka|spirits|sugar-free|sweetener|protein-bars|chewing|spices|teas|coffee|fibre", r.get("cat") or "")
    if not soft and abs(x - k) > max(22, .2 * max(x, k)):
        if abs(x - k / 4.184) < max(15, .12 * x): k /= 4.184  # в поле ккал записали кДж
        else: return None
    # Сухой перекус не бывает наполовину из воды: значит, цифры даны на порцию.
    dry = re.search("chocolate|candies|bars|biscuits|crisps|chips|crackers|nuts|wafers|popcorn|seeds|cereals", r.get("cat") or "") or re.search(r"twix|snickers|твикс|сникерс|чипс|сухарик|шоколад(?!н)|chips|вафли|печенье|арахис|семечк", (r.get("n") or "").lower())
    if dry and p + f + c < 60 and not re.search("ice-cream|frozen|beverages|milks|dairies|spreads|cakes|мороженое|молоко|напиток|сырок", (r.get("cat") or "") + (r.get("n") or "").lower()): return None
    return round(k, 1), round(p, 1), round(f, 1), round(c, 1)


def rows(src, world):
    import duckdb
    q = """select code, product_name n, generic_name gn, quantity q, brands b, categories_tags cat, countries_tags co, serving_quantity sq, product_quantity pq,
      try_cast(unique_scans_n as int) sc, "energy-kcal_100g" k, energy_100g kj, proteins_100g p, fat_100g f, carbohydrates_100g c
      from read_csv(?, delim='\t', header=true, quote='', escape='', all_varchar=true, ignore_errors=true, strict_mode=false, null_padding=true)
      where product_name is not null and energy_100g is not null and length(code) between 8 and 14"""
    cur = duckdb.connect().execute(q, [src]); names = [d[0] for d in cur.description]
    while part := cur.fetchmany(50000):
        for t in part:
            r = dict(zip(names, t)); co = r["co"] or ""
            local = bool(CIS.search(co)) or (bool(RU.search(r["n"])) and not FAR.search(co)) or bool(re.match(r"(46|487|481|482|470|478|485|486|476)\d{10}", r["code"]))
            if local or r["code"] in world: yield r, local


if __name__ == "__main__":
    src, world, out = sys.argv[1:]; world = set(open(world).read().split()); res, bad = [], 0
    for l in open(HERE + "/local.tsv", encoding="utf8"):
        if l.startswith("#") or not l.strip(): continue
        n, b, g, k, p, f, c, alt = l.rstrip("\n").split("|"); res.append(["", n, b, g, *map(float, (k, p, f, c)), alt, 10 ** 6])
    for r, local in rows(src, world):
        m = macro(r); n = clean(r["n"])[:90]
        if not m or len(n) < 2 or re.fullmatch(r"[\d\W]+", n): bad += 1; continue
        b = clean((r["b"] or "").split(",")[0])[:40]; g = grams(r["q"]) or (round(num(r["pq"])) if 3 <= (num(r["pq"]) or 0) <= 5000 else None) or grams(n)
        alt = " ".join(dict.fromkeys(w for w in clean(r["gn"])[:60].split() + clean(" ".join((r["b"] or "").split(",")[1:3])).split() if w.lower() not in (n + b).lower()))
        res.append([r["code"], n, b, g or "", *m, alt, (r["sc"] or 0) + (5 if local else 0)])
    # Одно и то же имя, а калории сильно другие: кто-то записал порцию вместо 100 г.
    same = {}
    for r in res: same.setdefault(re.sub(r"[^a-zа-я]", "", (r[1] + r[2]).lower())[:14], []).append(r[4])
    def odd(r):
        v = sorted(same[re.sub(r"[^a-zа-я]", "", (r[1] + r[2]).lower())[:14]]); m = v[len(v) // 2]
        return r[0] and len(v) > 2 and m > 150 and not .7 * m <= r[4] <= 1.4 * m
    n0 = len(res); res = [r for r in res if not odd(r)]; bad += n0 - len(res)
    head, rest = [r for r in res if not r[0]], sorted((r for r in res if r[0]), key=lambda r: -r[-1])
    with open(out, "w", encoding="utf8") as f:
        for r in head + rest: f.write("\t".join(str(x).removesuffix(".0") for x in r[:-1]) + "\n")
    print("товаров", len(res), "отброшено", bad)
