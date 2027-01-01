import table from './nutrients.json';

// Витамины и минералы считаем через состав: блюдо раскладываем на простые продукты из таблицы USDA SR28
// (nutrients.json собирает ml/vitamins.py). Состав блюд усреднённый, поэтому и числа приблизительные.
export const NUTRIENTS = [
  { k: 'fiber', name: 'Клетчатка', unit: 'г', f: 25, m: 30, from: 'гречка, фасоль, яблоки, капуста' },
  { k: 'ca', name: 'Кальций', unit: 'мг', f: 1000, m: 1000, from: 'творог, курт, айран, сыр' },
  { k: 'fe', name: 'Железо', unit: 'мг', f: 18, m: 10, from: 'печень, конина, говядина, чечевица' },
  { k: 'mg', name: 'Магний', unit: 'мг', f: 420, m: 420, from: 'гречка, орехи, семечки, фасоль' },
  { k: 'k', name: 'Калий', unit: 'мг', f: 3500, m: 3500, from: 'картофель, бананы, курага, фасоль' },
  { k: 'c', name: 'Витамин C', unit: 'мг', f: 100, m: 100, from: 'сладкий перец, киви, апельсины, капуста' },
  { k: 'a', name: 'Витамин A', unit: 'мкг', f: 800, m: 900, from: 'морковь, печень, тыква, яйца' },
  { k: 'd', name: 'Витамин D', unit: 'мкг', f: 15, m: 15, from: 'лосось, скумбрия, сельдь, яйца' },
  { k: 'b12', name: 'Витамин B12', unit: 'мкг', f: 3, m: 3, from: 'печень, рыба, мясо, молочное' },
  { k: 'na', name: 'Натрий', unit: 'мг', f: 2000, m: 2000, from: '', limit: true },
] as const;
export type Nutrients = number[]; // в порядке NUTRIENTS

const T = table as Record<string, number[]>;

// «~» — начало слова: «рис», но не «барбарис».
// шаблон названия | состав: продукт доля (на 1 г блюда). Первое совпадение побеждает.
const RULES = `
^(чай|зелёный чай).*молок|молочный чай|~шай|milk tea|латте|капучино|флэт|~раф|latte|cappuc|flat white|какао на молоке|^какао$|горячий шоколад|молочный коктейль|milkshake|хлопья с молоком|cocoa drink|суп молочный | milk .55
~чай|\\btea\\b|матча | tea 1
кофе|coffee|американо|эспрессо | coffee 1
кола|cola|coke|лимонад|мохито|pepsi|пепси|fanta|фанта|sprite|спрайт|газиров|квас|энергет|flash up|red bull|gorilla|dizzy|soda | cola 1
~вода|water|боржоми|сарыагаш | tea 0
сок апельс|orange juice|апельсиновый сок|фреш | ojuice 1
~сок|~соки|juice|нектар|морс|компот|смузи|пиала.*сок | ajuice 1
печеньк|печенье|печенья | cookie 1
печень трески | cod .5
~печень|субпродукт|паштет|фуа | liver .85, onion .1, salt .008
бешбармак|нарын | horse .3, pasta .5, onion .12, salt .008
куырдак | beef .35, liver .15, potato .3, onion .12, salt .008
плов.*куриц|рис с курицей|паэль | rice .55, chick .2, carrot .12, onion .06, oil .05, salt .009
плов | rice .52, lamb .18, carrot .16, onion .06, oil .07, salt .009
гуцзы|гёдза|дим-сам|чучвар|мампар | flour .22, beef .2, onion .1, cabbage .1, salt .008
манты с тыкв|самса с тыкв | flour .3, pumpkin .4, onion .1, oil .04, salt .007
мант|ханум|хинкали|пельмен | flour .3, beef .3, onion .15, salt .009
лагман|цомян|дунган|сырдак лап | pasta .3, beef .13, pepper .1, tomato .1, carrot .06, onion .06, oil .04, salt .009
ашлямфу|фунчоз|ттокпокки | rice .5, pepper .12, carrot .1, oil .03, soy .03
вареники.*карт | flour .35, potato .45, onion .05, salt .008
вареники.*твор | flour .38, cottage .4, egg .05
самса|пирог с мясом|пирожок с мясом|беляш|чебурек|гутап|пирожок жареный | flour .4, beef .25, onion .15, oil .1, salt .009
пирожок с капуст | flour .42, cabbage .4, oil .06, salt .009
пирожок с карт | flour .42, potato .4, oil .06, salt .009
пирожок | flour .45, cabbage .25, beef .1, oil .06, salt .009
баурсак|шелпек|хворост|чуррос|пончик|donut | flour .55, milk .2, oil .18, egg .05, salt .006
лепёшк|лаваш|таба нан|тандыр|пита|тортиль | flour .68, salt .012
хачапури|пицца марг|пицца|pizza|чесночный хлеб|кесадил | flour .38, gouda .25, tomato .15, salt .008
донер|шаурма|буррито|~тако\\b|~тако|сэндвич с кур|сэндвич|сандвич|sandwich|кимпаб | flour .3, chick .25, cabbage .1, tomato .1, mayo .06, salt .01
чизбургер|бургер|burger | flour .3, beef .33, gouda .06, tomato .06, mayo .06, salt .009
хот-дог|сосиска в тесте|hot dog | flour .42, sausage .4, catsup .06
бутерброд.*рыб | bread .5, smoked .4, butter .1
бутерброд.*сыр | bread .6, gouda .3, butter .1
бутерброд.*масл | bread .75, butter .25
бутерброд | bread .6, sausage .35, butter .05
шурпа|сорпа|кеспе|суп куриный|суп рис|суп с фрик|уха|харчо|фо-бо|рамен|том-ям | potato .12, carrot .05, beef .07, pasta .08, onion .04, salt .009
наурыз|ашыган | kefir .5, barley .15, beef .06, salt .005
борщ | beets .12, cabbage .1, potato .1, beef .06, tomato .05, carrot .05, onion .04, salt .009
~щи | cabbage .2, potato .1, beef .06, carrot .05, onion .04, salt .009
солянка|рассольник | pickle .1, sausage .08, beef .06, potato .06, tomato .06, salt .009
окрошка | kefir .5, potato .1, cucumber .15, egg .07, sausage .08, salt .006
суп.*тыкв | pumpkin .6, milk .15, onion .06, salt .008
суп.*гриб | mushroom .3, milk .25, potato .15, salt .008
суп.*(горох|чечев)|фасоль|лобио|чечевиц|горох.*кон | lentil .35, carrot .06, onion .06, salt .008
~суп|soup|лапша быстр|роллтон|доширак|ролтон|noodle | pasta .3, potato .05, salt .013
казы|карта, шужук|шужук|конин|қазы|horse | horse .9, salt .012
сырдак|вяленое|джерки|jerky|бастурма|мясная нарез | beef 1.2, salt .025
шашлык.*(свин)|свинин|самгёп|рёбр|pork | pork .95, onion .05, salt .008
шашлык.*(баран)|баран|сірне|lamb | lamb .92, onion .06, salt .008
наггет|стрипс|чикенбургер|nugget | chick .6, flour .25, oil .1, salt .011
куриц|курин|курочк|цыпл|индей|chicken|turkey | chick .92, onion .04, salt .007
котлет.*рыб|крабовые котл | cod .7, flour .12, egg .06, oil .06, salt .008
котлет.*(кур|киев) | chick .7, flour .1, egg .05, oil .06, salt .008
макароны с котл|макароны по-фл|паста бол|лазан | pasta .5, beef .22, tomato .12, onion .05, salt .008
пюре с котл | potato .5, beef .25, milk .07, butter .03, salt .008
гречка с | buckwheat .6, beef .25, onion .05, salt .008
перец фарш|фарширов.*перец | pepper .4, beef .2, rice .15, onion .05, salt .008
котлет|тефтел|фрикад|люля|фарш|зразы | beef .7, onion .12, flour .08, egg .04, salt .009
голубц|долма|димляма | cabbage .3, beef .22, rice .2, tomato .1, carrot .06, salt .008
гуляш|бефстр|жаркое|рагу мяс|мясо тушён|мясо по-|курица карри | beef .5, potato .2, onion .08, tomato .08, oil .04, salt .008
говяд|стейк говяж|мясо|beef|язык|тартар | beef .95, salt .007
сосис|колбас|ветчин|салями|сервелат|sausage|хот дог|бекон | sausage 1
яичница с пом | egg .7, tomato .25, oil .05, salt .007
яичниц|омлет|яйц|яйцо|egg | egg .97, salt .004
лосос|сёмг|форел|икра красн|salmon | salmon .98, salt .006
слабосол|копчён.*рыб|рыба солён | smoked 1
скумбр|mackerel | mackerel 1, salt .006
сельдь под|мимоза | herring .15, beets .25, potato .2, carrot .12, egg .08, mayo .15
сельд|селёд|herring | herring 1
тунец|тунц|шпрот|сардин|килька|tuna | tuna 1
кревет|кальмар|миди|устриц|гребешк|улитк|морепрод|shrimp | shrimp .95, salt .006
краб.*(палоч|салат)|сурими | crab .6, corn .15, egg .1, mayo .12
рыб|треск|минта|судак|~хек|fish|севич|~сом|сазан | cod .92, oil .04, salt .007
сушки|баранк|соломк|крекер|cracker|гренк|~тост|брускетт|сухар|хлебц|кириеш|flint|флинт|grizzly | bread 1.25, salt .012
суши|ролл|кимбап | rice .6, salmon .15, cucumber .1, soy .03
жареный рис|рис с овощ|ризотто|пибимп|вок | rice .6, carrot .1, pepper .08, egg .06, oil .04, salt .008
гречк|гречнев|buckwheat | buckwheat .97, salt .004
рисовая каша|манная|каша.*молок | milk .6, rice .3, salt .003
~рис|\\brice\\b | rice .98, salt .004
овсян|геркулес|oat|хлопья овс | oats .9, milk .1, salt .003
мюсли|гранол|granola|muesli | oatdry .7, raisin .1, almond .1, honey .1
булгур|перлов|кускус|пшён|пшен|кукурузная каша|ячнев|талкан|жент|~тары|киноа | barley .97, salt .004
хлопья|flakes|шарики|cereal | corndry .95, salt .01
карбонар|макароны с сыр|паста с кур | pasta .55, gouda .12, egg .06, milk .1, salt .008
макарон|паста|спагет|pasta|spaghetti|вермиш|лапша | pasta .97, salt .004
хлеб.*(рж|чёрн|бород)|rye | ryebread 1
хлеб.*цельн | wwbread 1
~хлеб|~батон\\b|~батон |багет|bread | bread 1
луковые кольца|картофель фри|рыба с карт | fries 1, salt .005
чипс|chips|lay.?s|pringles|lays | chips 1
пюре|картофельн.*запек | potato .82, milk .1, butter .04, salt .008
картоф|картош|драник|potato | potato .9, oil .05, salt .007
салат.*(цезарь|кур)|с курицей и майон | cabbage .35, chick .25, gouda .08, tomato .12, mayo .12, salt .005
оливье|салат мясн | potato .3, carrot .1, egg .1, peas .12, sausage .12, pickle .1, mayo .14
винегрет|салат из свёк|свёкл|beet | beets .5, potato .15, carrot .12, pickle .1, oil .06, salt .005
салат.*грец|капрез | tomato .35, cucumber .25, feta .18, pepper .1, oil .08
салат|ачичук|свежие овощ|овощн.*нарез | tomato .45, cucumber .4, onion .05, oil .06, salt .004
морковь по-кор|морков|carrot | carrot .9, oil .07, salt .008
кимчи|соленья|огур.*(сол|марин)|pickle | pickle 1
квашен|sauerkraut | sauerkraut 1
огур|cucumber | cucumber 1
томатн|кетчуп|ketchup | catsup 1
помид|томат|tomato | tomato 1
перец|pepper | pepper 1
капуст.*(брок)|брокк|broccoli | broccoli 1
капуст|cabbage | cabbage .95, oil .02
кабач|цукин|оладьи из каб | zucchini .85, oil .06, salt .007
баклаж | eggplant .7, tomato .12, oil .1, salt .008
рагу овощ|овощи|vegetable|редис | zucchini .3, pepper .2, carrot .2, tomato .2, oil .05, salt .006
зелень|петруш|укроп|шпинат|салатн | parsley 1
гриб|шампин|mushroom | mushroom .93, oil .05, salt .006
кукуруз|corn\\b|начос | corn 1
горошек|peas | peas 1
~нут|хумус|фалаф|hummus | chickpea .85, oil .08, salt .008
авокадо|avocado | avocado 1
олив|маслин | olives 1
тофу|соев.*сыр|tofu | tofu 1
яблоч|яблок|apple | apple 1
банан|banana | banana 1
груш|pear | pear 1
мандарин|клемент | mandarin 1
апельс|грейп|orange | orange 1
виногр|grape | grape 1
арбуз | watermelon 1
дын | melon 1
клубник|strawberr | strawberry 1
малин|ежевик|raspb | raspberry 1
черник|смородин|голубик | blueberry 1
вишн|череш|cherry | cherry 1
персик|нектарин | peach 1
слив[аы]|чернослив | plum 1
курага|урюк|dried apric | dapricot 1
абрикос | apricot 1
киви|kiwi | kiwi 1
ананас | pineapple 1
манго|mango | mango 1
гранат | pomegranate 1
хурм | persimmon 1
лимон | lemon 1
финик | dates 1
изюм|raisin | raisin 1
фрукт|ягод | apple .4, orange .2, banana .2, grape .2
грецк|walnut | walnut 1
миндал|almond | almond 1
кешью|cashew | cashew 1
фисташ|pistach | pistachio 1
арахис|peanut|козинак | peanut 1, salt .004
семеч|sunflower | sunflower 1
орех|фундук|\\bnuts | walnut .3, almond .3, cashew .2, peanut .2
вафл.*бельг|панкейк|оладьи|блин|pancake | flour .4, milk .4, egg .12, oil .05, salt .005
сырник|запеканка твор|ватруш | cottage .65, flour .18, egg .1, oil .04
творог|сырок|творож|cottage | cottage 1
иримш | cottage 1.6
курт | gouda .8, salt .02
кефир|айран|ряженк|шубат|кумыс|тан\\b|kefir | kefir 1
йогурт|yog|actimel|danon|активи | yogurt 1
сметан|сливк|sour cream | sour 1
сливочное масло|каймак|butter\\b | butter 1
сгущ | condensed 1
сыр плав|плавлен | gouda .7, salt .01
брынз|фета|сыр белый | feta 1
моцар | mozz 1
~сыр|cheese|чизкейк | gouda 1
молок|milk\\b|сүт | milk 1
морож|пломбир|ice cream|эскимо|bahroma | icecream 1
шоколад.*(тём|горьк)|dark choc | darkchoc 1
twix|твикс|mars\\b|марс|snickers|сникерс|picnic|пикник|bounty|баунти|nuts|kitkat|milky|шоко|choc|конфет|candy|m&m|milka|батончик|трюфел|nutella | milkchoc 1
халв | halva 1
чак-чак|пахлав | flour .45, honey .3, oil .1, walnut .1, egg .05
печень|печен|cookie|пряник|вафл|wafer|biscuit|кекс|маффин|oreo|рулет|чокопай|choco pie|круассан|croissant|булоч|булк|сдоб|эклер|слойк | cookie 1
торт|cake|пирог сл|тирам|пирож.*(картош)|панна|брюле|десерт | cake 1
~мёд|honey | honey 1
варень|джем|jam\\b|повидл | jam 1
сахар|зефир|haribo|желейн|bonbon|мармелад|marshm|sugar|леден | sugar 1
майонез|mayo | mayo 1
~масло|\\boil | oil 1
соевый соус | soy 1
~(вода|пиво|вино|шампанское|водка|коньяк) | salt 0
попкорн|popcorn | popcorn 1, salt .008
протеинов | milk 1.5
`;
const LIST: [RegExp, [string, number][]][] = RULES.trim().split('\n').map((l) => {
  const cut = l.lastIndexOf(' | '); // в шаблоне бывает «|» без пробелов
  return [new RegExp(l.slice(0, cut).replace(/~/g, '(?<![а-яёa-z])'), 'i'), l.slice(cut + 3).split(',').map((x): [string, number] => { const [n, w] = x.trim().split(' '); return [n, +w]; })];
});

const memo = new Map<string, Nutrients | null>();
/** Витамины и минералы на 100 г по названию. null — состав неизвестен. */
export function nutrientsOf(name: string): Nutrients | null {
  let r = memo.get(name);
  if (r === undefined) {
    const hit = LIST.find(([re]) => re.test(name));
    r = hit ? NUTRIENTS.map((_, i) => hit[1].reduce((s, [n, w]) => s + T[n][i] * w, 0)) : null;
    memo.set(name, r);
  }
  return r;
}
export const COMPONENTS = new Set(LIST.flatMap(([, m]) => m.map((x) => x[0])));
