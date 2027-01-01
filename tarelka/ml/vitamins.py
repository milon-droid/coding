"""Таблица простых продуктов: python vitamins.py <ABBREV.txt из USDA SR28> <куда nutrients.json>. Данные USDA — общественное достояние."""
import json, sys

IDS = dict(rice="20445", buckwheat="20010", barley="20006", pasta="20421", oats="08121", oatdry="20038", corndry="20422", flour="20481", ryebread="18060", wwbread="18075",
           bread="18071", potato="11363", fries="21138", chips="19411", chick="05064", beef="13810", lamb="17012", horse="17171", pork="10022", liver="13326", sausage="07008",
           egg="01129", salmon="15237", smoked="15179", cod="15016", mackerel="15047", herring="15041", tuna="15119", shrimp="15271", crab="15138", cabbage="11109", sauerkraut="11439",
           beets="11080", carrot="11124", onion="11282", pepper="11821", tomato="11529", cucumber="11205", zucchini="11477", eggplant="11210", broccoli="11091", pumpkin="11423",
           corn="11168", peas="11305", lentil="16070", chickpea="16057", mushroom="11260", avocado="09037", olives="09193", tofu="16126", parsley="11297", pickle="11937",
           apple="09003", banana="09040", pear="09252", orange="09200", mandarin="09218", grape="09132", watermelon="09326", melon="09181", strawberry="09316", raspberry="09302",
           blueberry="09050", cherry="09070", peach="09236", plum="09279", apricot="09021", dapricot="09032", kiwi="09148", pineapple="09266", mango="09176", pomegranate="09286",
           persimmon="09263", lemon="09150", dates="09087", raisin="09298", walnut="12155", almond="12061", cashew="12087", peanut="16087", pistachio="12151", sunflower="12036",
           milk="01077", kefir="01088", yogurt="01116", cottage="01012", sour="01056", butter="01145", condensed="01095", gouda="01022", feta="01019", mozz="01026", icecream="19095",
           oil="04506", mayo="04025", catsup="11935", soy="16123", honey="19296", sugar="19335", jam="19297", milkchoc="19120", darkchoc="19904", halva="19117", cookie="18204",
           cake="18133", coffee="14209", tea="14355", cola="14400", ojuice="09206", ajuice="09016", popcorn="19034", salt="02047")
COL = [8, 10, 11, 12, 14, 20, 33, 41, 31, 15]  # клетчатка, Ca, Fe, Mg, K, C, A, D, B12, Na

rows = {}
for l in open(sys.argv[1], encoding="latin1"):
    c = [x.strip("~") for x in l.rstrip("\n").split("^")]; rows[c[0]] = c
out = {}
for k, i in IDS.items():
    if i not in rows: raise SystemExit(f"нет {k} {i}")
    c = rows[i]; out[k] = [round(float(c[j] or 0), 3) for j in COL]; print(k, c[1], c[3], out[k])
for k in ("milk", "kefir", "yogurt"): out[k][7] = 0.1  # в США молоко обогащают витамином D, у нас обычно нет
out["cookie"][2] = out["cake"][2] = 1.2; out["bread"][2] = min(out["bread"][2], 1.6)  # там же обогащают муку железом
json.dump(out, open(sys.argv[2], "w"), separators=(",", ":"))
