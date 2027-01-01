// Продукты, из которых приложение подбирает рецепт. Порядок строк совпадает со строками public/model/pantry.bin:
// после правки списка его надо пересобрать (ml/pantry.py).
// название | как описать продукт модели по-английски (варианты через ;) | другие названия
export const PANTRY_RAW = `
Картофель|raw potatoes; whole unpeeled potatoes|картошка
Морковь|raw carrots|
Лук|whole onions; yellow onions|луковица репчатый
Чеснок|garlic bulbs and cloves|
Капуста|a head of white cabbage; green cabbage|
Свёкла|raw beetroots|свекла бурак
Помидоры|fresh red tomatoes|томаты помидор
Огурцы|fresh cucumbers|огурец
Перец сладкий|bell peppers, capsicum|болгарский
Баклажаны|raw eggplants, aubergines|баклажан
Кабачки|raw zucchini, courgettes|кабачок цукини
Тыква|raw pumpkin; pieces of raw pumpkin|
Брокколи|raw broccoli|
Цветная капуста|raw cauliflower head|
Грибы|raw mushrooms, champignons|шампиньоны
Зелень|bunch of parsley, dill and cilantro; green onions, scallions|укроп петрушка кинза лук зелёный
Салат листовой|lettuce leaves; spinach leaves|шпинат айсберг
Редис|radishes|редька
Имбирь|ginger root|
Острый перец|chili peppers|чили
Кукуруза|corn cobs; canned sweet corn|
Горошек|green peas|
Яблоки|apples|яблоко
Бананы|bananas|банан
Апельсины|oranges; mandarins|апельсин мандарины
Лимон|lemons|лайм
Груши|pears|груша
Виноград|grapes|
Ягоды|strawberries; raspberries, blueberries, mixed berries|клубника малина черника смородина
Курага и изюм|dried apricots; raisins|сухофрукты чернослив
Авокадо|avocados|
Говядина|raw beef meat; raw red meat on a board|мясо
Баранина|raw lamb meat with bone|
Конина|raw horse meat; kazy horse sausage|казы
Курица|raw chicken; raw chicken breast fillet|куриное филе грудка окорочка бёдра
Фарш|raw minced meat, ground beef|
Печень|raw liver|
Колбаса|sausage, salami; ham|ветчина сервелат
Сосиски|frankfurter sausages, wieners|сардельки
Рыба|raw whole fish; raw fish fillet|минтай сом судак скумбрия
Красная рыба|raw salmon fillet; salted salmon|лосось сёмга форель
Консервы рыбные|canned fish; canned tuna|тунец сардина шпроты
Креветки|raw shrimp|
Яйца|eggs; eggs in a carton|яйцо
Молоко|a bottle of milk; a carton of milk|сүт
Айран или кефир|a bottle of kefir, ayran|айран кефир
Сметана|sour cream in a cup|
Творог|cottage cheese, curd|
Йогурт|plain yogurt in a cup|
Сыр|a block of cheese; sliced cheese|
Сливочное масло|a stick of butter|масло сливочное
Рис|uncooked white rice|
Гречка|uncooked buckwheat groats|
Макароны|uncooked pasta, macaroni; spaghetti|паста спагетти лапша
Овсянка|dry oat flakes|овсяные хлопья геркулес
Чечевица|dry lentils|
Фасоль|beans; canned beans|нут
Мука|a bag of flour; white flour in a bowl|
Хлеб|a loaf of bread; sliced bread|батон
Лаваш|thin lavash flatbread, tortilla|
Лепёшка|round tandoor flatbread|тандырная таба нан
Томатная паста|jar of tomato paste; ketchup|кетчуп
Майонез|mayonnaise|
Солёные огурцы|pickled cucumbers in a jar|соленья
Орехи|walnuts; almonds, mixed nuts|миндаль грецкие
Мёд|a jar of honey|
Пельмени|frozen dumplings, pelmeni|манты замороженные
`;
/** То, что на кухне не еда: модель выбирает это, когда на кусочке снимка продуктов нет. */
export const PANTRY_NONE = ['empty table', 'kitchen counter', 'fridge shelf, empty', 'plate, bowl or cutlery', 'plastic bag', 'a person, a hand', 'blurred background, wall or floor', 'text on a package'];
export const PANTRY = PANTRY_RAW.trim().split('\n').map((l) => { const [name, en, alt] = l.split('|'); return { name, en: en.split('; '), alt }; });
/** Это есть почти на любой кухне, поэтому в «не хватает» не попадает. */
export const STAPLES = 'соль, перец, сахар, растительное масло и вода';
