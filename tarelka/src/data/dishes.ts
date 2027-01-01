import type { Food } from '../lib/nutrition';
import { FOODS } from './foods';

// Что умеет узнавать офлайн-модель. Порядок строк совпадает со строками матрицы public/model/dishes.bin,
// поэтому после правки списка её нужно пересобрать: ml/build.py.
// название | как описать блюдо модели по-английски (варианты через ;) | ккал, белки, жиры, углеводы, порция (если блюда нет в справочнике) | x = у нас едят редко
export const DISHES_RAW = `
Бешбармак|beshbarmak, boiled horse meat or lamb on wide flat noodles with onions
Куырдак|kuurdak, fried lamb and offal with potatoes and onions
Плов с бараниной|Uzbek plov, rice pilaf with lamb and carrots
Плов с курицей|chicken pilaf with rice and carrots
Манты|manti, large steamed dumplings; manti with carrots and meat on a plate
Манты с тыквой|manti with pumpkin filling|165,5.5,6,22.5,250
Лагман|lagman, hand-pulled noodles in soup with beef and vegetables
Лагман жареный (цомян)|fried lagman tsomyan, stir-fried hand-pulled noodles with meat and peppers|185,8,8.5,19,350
Самса с мясом|samsa, baked triangular meat pastry with sesame seeds
Самса с тыквой|pumpkin samsa pastry|240,5.5,11,30,130
Баурсаки|baursak, small round fried dough balls
Шелпек|shelpek, thin round fried flatbread
Лепёшка тандырная|tandoor bread, round Uzbek non flatbread
Казы|kazy, sliced horse meat sausage
Карта, шужук|shuzhuk and karta, sliced Kazakh horse meat delicacies|330,20,27,0,60
Мясная нарезка|cold cuts platter, sliced meat|230,19,16.5,1.5,100
Сырдак, вяленое мясо|dried horse meat slices|250,38,10,1,50
Шурпа|shurpa, clear lamb soup with large potatoes and carrots
Сорпа|sorpa, clear meat broth in a bowl|45,4.5,2.8,0.3,300
Кеспе|kespe, Kazakh noodle soup with meat
Наурыз-коже|nauryz kozhe, white milky drink soup with grains
Мампар|mampar, soup with small dough pieces, meat and vegetables|85,5,3.5,8.5,350
Дунганская лапша|dungan noodles with vegetables and meat|130,7,5,14.5,350
Ашлямфу|ashlyamfu, cold spicy noodle soup with starch jelly|60,2,2,8.5,400
Чучвара, пельмени в бульоне|dumpling soup chuchvara, small dumplings in broth|95,5,4,9.5,350
Сірне, тушёная баранина|sirne, braised lamb with potatoes|185,14,12,5.5,300
Нарын|naryn, finely cut noodles with horse meat|210,13,11,15,250
Димляма|dimlama, stewed meat with cabbage, potatoes and carrots|95,6,5,6.5,350
Ханум|khanum, steamed rolled dough with potato and meat|175,6,7,22,250
Курт|kurt, white dried salty yogurt balls
Иримшик|irimshik, brown dried curd cheese crumbs
Жент|zhent, sweet pressed millet and curd dessert|460,10,22,56,50
Талкан|talkan, ground roasted grain powder|370,11,4,72,40
Чак-чак|chak-chak, fried dough pieces with honey
Кумыс|kumis, white fermented mare milk in a bowl
Шубат|shubat, fermented camel milk
Чай с молоком|tea with milk in a bowl or cup
Чай без сахара|cup of black tea
Шашлык из баранины|lamb shashlik skewers with onion
Шашлык из говядины|beef shashlik, grilled meat cubes on skewers|215,25,12.5,0.5,200
Шашлык куриный|chicken shashlik skewers
Люля-кебаб|lula kebab, minced meat kebab on a skewer
Донер|doner kebab wrap, shawarma in lavash
Донер на тарелке|doner plate with fries, meat and salad|190,11,10,14.5,400
Куриный гриль|whole grilled rotisserie chicken|220,25,13,0.5,200
Чебурек|cheburek, large fried half-moon meat pastry
Беляш|belyash, fried round meat pie with hole
Гутап, лепёшка с начинкой|gutab, flatbread stuffed with greens|230,6.5,9.5,29,150
Хачапури|khachapuri, Georgian cheese bread
Хачапури по-аджарски|adjarian khachapuri, boat-shaped cheese bread with egg|270,11,13,27,350
Хинкали|khinkali, Georgian dumplings with twisted top|190,9.5,8,20,250
Пельмени отварные|pelmeni, small boiled meat dumplings; pelmeni with sour cream
Пельмени жареные|fried pelmeni dumplings|290,11,17,23,200
Вареники с картофелем|vareniki, half-moon boiled dumplings with potato
Вареники с творогом|sweet vareniki with cottage cheese
Котлеты рыбные|fish cutlets, fried fish patties; fish cutlets with tomato|165,14,8,9.5,150
Котлеты мясные|homemade fried meat cutlets; ground beef patties|245,15,17,8,150
Котлеты куриные|chicken cutlets, light fried chicken patties|190,18,10,7,150
Котлета по-киевски|chicken Kiev cutlet in breadcrumbs|280,17,19,11,170
Тефтели в соусе|meatballs in tomato sauce
Голубцы|golubtsy, stuffed cabbage rolls
Перец фаршированный|stuffed bell peppers with meat and rice
Долма|dolma, stuffed grape leaves
Зразы картофельные|potato zrazy, potato patties stuffed with meat|180,6.5,8.5,20,180
Драники|draniki, crispy grated potato pancakes
Оладьи из кабачков|zucchini fritters|130,4,7.5,12,180
Гуляш|beef goulash in gravy
Бефстроганов|beef stroganoff in creamy sauce
Жаркое с картофелем|zharkoe, meat stew with potatoes|130,8,7,9.5,350
Мясо по-французски|meat baked with cheese, tomato and mayonnaise|245,16,18.5,3.5,200
Мясо тушёное|stewed beef pieces|220,27,12.5,0,150
Мясо отварное|boiled meat pieces on a plate|225,28,12.5,0,150
Мясо жареное|fried meat pieces|260,26,17,0.5,150
Баранина на кости|lamb on the bone, boiled lamb pieces|270,24,19.5,0,200
Стейк говяжий|beef steak
Свинина жареная|fried pork chop
Рёбра|barbecue ribs|290,22,21,4,250
Печень жареная|fried liver with onions|175,24,7,4.5,150
Язык отварной|boiled sliced beef tongue|230,19.5,16.5,1,100
Куриная грудка отварная|boiled chicken breast
Куриная грудка жареная|grilled or fried chicken breast fillet
Куриная голень|chicken drumsticks|210,24,12.5,0,150
Куриное бедро запечённое|baked chicken thighs and legs
Крылышки куриные|chicken wings
Курица с картофелем|roast chicken with potatoes|155,12,7.5,10,350
Курица в сливочном соусе|chicken in creamy sauce|165,15.5,10,3.5,250
Наггетсы куриные|chicken nuggets
Стрипсы, курица в панировке|crispy fried chicken strips, KFC style|280,19,16,15,180
Лосось запечённый|baked salmon fillet
Рыба жареная|pan-fried fish pieces|190,18,11,4.5,150
Рыба запечённая|whole baked fish|145,20,7,0.5,180
Рыба отварная|boiled white fish|90,18,1.6,0,150
Рыба слабосолёная|slices of cured red fish|190,21,11.5,0,50
Сельдь солёная|salted herring with onion
Скумбрия запечённая|baked mackerel
Креветки варёные|boiled shrimp
Баклажаны с помидором, майонезом и чесноком|fried eggplant slices with tomato, mayonnaise and garlic; eggplant and tomato stacks|145,1.5,12,7.5,200
Рулетики из баклажанов|eggplant rolls with cheese filling|165,4,14,6,180
Баклажан жареный|fried eggplant slices
Баклажаны острые|spicy Asian fried eggplant in sauce|150,2,10,13.5,200
Икра кабачковая|squash caviar vegetable spread|97,1.2,7,7.5,100
Рагу овощное|vegetable stew ragout
Капуста тушёная|braised cabbage
Овощи на гриле|grilled vegetables
Овощи отварные|steamed vegetables, broccoli, cauliflower, carrots|38,2.2,0.4,6.5,200
Грибы жареные|fried mushrooms|75,3.8,5,4,120
Борщ|borscht, red beet soup with sour cream
Щи|shchi, cabbage soup
Солянка|solyanka, soup with sausages, olives and lemon
Рассольник|rassolnik, soup with pickles and barley|50,2.2,2.2,5.8,300
Суп куриный с лапшой|chicken noodle soup
Суп с фрикадельками|soup with meatballs, potatoes and carrots|60,3.5,2.8,5.5,300
Суп гороховый|pea soup
Суп рисовый|rice soup with meat|55,3,2,6.5,300
Суп чечевичный|red lentil cream soup with lemon|75,4.2,2.5,9.5,300
Суп овощной|vegetable soup|35,1.2,1.4,4.8,300
Суп молочный|milk noodle soup|75,2.9,2.3,10.8,300
Уха|ukha, clear fish soup
Харчо|kharcho, spicy red Georgian soup with rice
Окрошка|okroshka, cold soup with kefir, cucumber and radish|63,3.8,3.4,4.1,300
Крем-суп грибной|cream of mushroom soup
Крем-суп тыквенный|pumpkin cream soup
Рамен|ramen
Лапша быстрого приготовления|instant noodles in a bowl|120,2.8,5,16,350
Фо-бо|pho bo, Vietnamese beef noodle soup
Том-ям|tom yum soup with shrimp
Гречка отварная|boiled buckwheat groats
Гречка с мясом|buckwheat with meat|160,10,6.5,16,300
Рис отварной|plain boiled white rice
Рис с овощами|rice with vegetables|125,2.8,3,22,250
Рис с курицей|rice with chicken|150,10,4,18.5,300
Булгур отварной|cooked bulgur
Перловка отварная|cooked pearl barley
Макароны отварные|plain cooked pasta
Макароны по-флотски|navy style pasta with ground meat|195,9.5,8,21,280
Макароны с сыром|macaroni and cheese|210,8.5,9.5,22.5,250
Макароны с котлетой|pasta with a cutlet|185,8.5,7.5,21,300
Пюре с котлетой|mashed potatoes with a cutlet|150,6.5,8,13,300
Гречка с котлетой|buckwheat with a cutlet|150,7.5,6.5,16,300
Макароны с мясом|pasta with pieces of stewed beef; macaroni with a lot of meat|195,11,7.5,21,300
Макароны с курицей|pasta with pieces of chicken|175,12,4.5,21,300
Макароны с сосисками|pasta with sausages; macaroni with boiled sausages on a plate|200,7.5,9.5,21,300
Рис с мясом|white rice with pieces of stewed meat|180,10,7,19.5,300
Пюре с мясом|mashed potatoes with stewed meat and gravy|150,10,7.5,10.5,300
Пюре с курицей|mashed potatoes with chicken|140,11,6,10.5,300
Гречка с курицей|buckwheat with chicken|140,12.5,3.5,14.5,300
Картофель жареный с мясом|fried potatoes with fried meat pieces|205,11,11,15.5,300
Картофельное пюре|mashed potatoes
Картофель жареный|home-fried potatoes
Картофель отварной|boiled potatoes with dill
Картофель запечённый|baked potato wedges, country style potatoes
Картофель фри|French fries
Картофельная запеканка с мясом|potato casserole with minced meat
Овсянка|oatmeal porridge with fruit|102,3.8,3.6,14,250
Рисовая каша на молоке|rice milk porridge
Манная каша на молоке|semolina porridge
Пшённая каша|millet porridge
Кукурузная каша|yellow corn porridge, polenta|86,1.9,0.5,18.5,200
Хлопья с молоком|breakfast cereal with milk|130,3.8,2.3,24,250
Мюсли|granola
Яичница|fried eggs, sunny side up
Яичница с колбасой|fried eggs with sausage|225,13,18.5,1.2,180
Яичница с помидорами|scrambled eggs with tomatoes, shakshuka|125,7.5,9,3.5,250
Омлет|omelette
Яйцо варёное|boiled eggs
Сосиски|boiled sausages
Колбаса варёная|slices of boiled bologna sausage
Колбаса копчёная|slices of smoked salami sausage
Блины|bliny, thin Russian crepes
Блины с мясом|crepes stuffed with meat|215,9.5,10,21.5,200
Оладьи|oladi, thick fluffy pancakes
Сырники|syrniki, fried cottage cheese pancakes
Запеканка творожная|cottage cheese casserole slice
Творог|cottage cheese in a bowl|145,16.5,7,2.2,180
Сметана|bowl of sour cream|205,2.6,20,3.4,50
Йогурт|bowl or cup of yogurt|75,4,2.8,8,150
Кефир, айран|glass of ayran or kefir|45,2.8,2,3.8,250
Молоко|glass of milk|56,2.9,2.8,4.7,250
Каймак, сливочное масло|butter|650,1.5,71,1.5,15
Сыр|sliced yellow cheese|360,25,28.5,1,40
Сыр белый, брынза|white brine cheese pieces|264,17,21,2,40
Хлеб белый|slices of white bread
Хлеб ржаной|slices of dark rye bread
Лаваш|thin lavash bread
Булочка сдобная|sweet bun
Булочка с корицей|cinnamon roll|340,6.5,13,49,100
Ватрушка|vatrushka, bun with cottage cheese|300,10,10.5,42,100
Круассан|croissant
Пирожок печёный|baked pirozhki, small oval pies|245,7.5,8.5,34,90
Пирожок жареный|fried pirozhki|290,7,14.5,33,90
Пирог с мясом|meat pie slice|260,10.5,13,26,180
Пирог сладкий|sweet pie with berries or apples|270,4,10.5,41,130
Сосиска в тесте|sausage roll in dough|310,10,18,28,110
Бутерброд с колбасой|open sandwich with sausage
Бутерброд с сыром|open sandwich with cheese
Бутерброд с маслом|bread with butter|350,6.5,17.5,41.5,50
Бутерброд с красной рыбой|open sandwich with red fish|225,12,9.5,23.5,70
Бутерброд с творожным сыром|slice of bread with cream cheese spread|235,7.5,11,26.5,50
Бутерброд с сыром и колбасой|open sandwich with cheese and sausage; slice of bread with salami and cheese|300,13,17.5,22.5,60
Бутерброд с ветчиной|slice of bread with ham|210,12,6,26.5,55
Бутерброд с икрой|bread with butter and red caviar|270,13,13,25,50
Бутерброд с яйцом|toast with egg on top|210,11,9,21,90
Тост с авокадо|avocado toast|210,5.5,11,22.5,90
Бутерброд с вареньем|slice of bread with jam; toast with honey|275,6.5,2.5,57,45
Гренки, тосты|French toast, fried bread slices|255,8.5,12.5,27,100
Сэндвич|sandwich with chicken and vegetables|225,14,9,22,200
Бургер|hamburger
Чизбургер|cheeseburger
Чикенбургер|chicken burger
Хот-дог|hot dog
Пицца|pizza; slices of pizza|266,11,11,31,250
Салат оливье|Olivier salad, diced potato salad with mayonnaise
Салат из огурцов и помидоров|cucumber and tomato salad|70,1,5.5,4.2,180
Салат ачичук|achichuk, thinly sliced tomato and onion salad|30,1,0.3,5.8,150
Свежие овощи|sliced fresh cucumbers and tomatoes on a plate|20,0.9,0.2,3.6,150
Салат цезарь с курицей|Caesar salad with chicken
Салат греческий|Greek salad with feta and olives
Сельдь под шубой|shuba, layered beet salad with herring
Винегрет|vinegret, diced beet salad
Салат из свёклы|grated beet salad with garlic|105,1.6,6.5,9.5,150
Салат из капусты|fresh cabbage slaw salad
Морковь по-корейски|Korean carrot salad
Салат крабовый|crab stick salad with corn and mayonnaise|165,5.5,11,11,180
Салат мимоза|mimosa salad, layered fish salad with grated egg|200,7,17,4.5,180
Салат с курицей и майонезом|chicken salad with mayonnaise|190,10.5,14.5,4,180
Салат мясной|meat salad with vegetables strips|140,9.5,9,5,200
Салат фунчоза|funchoza, glass noodle salad with vegetables|115,2.5,4,17,200
Салат с тунцом|tuna salad|120,11,6.5,4,200
Соленья|pickled cucumbers and tomatoes|16,0.8,0.1,2.5,100
Квашеная капуста|sauerkraut|27,1.6,0.1,4.4,120
Кимчи|kimchi|35,2,0.6,5,100
Паста карбонара|pasta carbonara
Паста болоньезе|spaghetti bolognese
Паста с курицей и грибами|creamy pasta with chicken and mushrooms|190,10,8.5,18.5,300
Лазанья|lasagna
Вок с курицей|wok noodles with chicken and vegetables
Жареный рис|fried rice with egg and vegetables|170,5.5,6,23.5,280
Суши, роллы|sushi rolls|165,6.5,5,23,200
Курица по-азиатски|sweet and sour chicken, Chinese style|190,14,9,13.5,280
Мясо по-китайски|Chinese stir-fried beef with peppers|155,12.5,8.5,7.5,280
Ттокпокки|tteokbokki, spicy rice cakes|170,4,2.5,33,250
Кимпаб|gimbap|165,5.5,5,24.5,200
Самгёпсаль, жареная свинина|grilled pork belly|480,16,46,0,150
Хумус|hummus
Фасоль, лобио|stewed beans lobio|110,6,3.5,14,200
Кукуруза варёная|boiled corn on the cob
Яблоки|apples|52,0.3,0.2,13.5,170
Бананы|bananas|90,1.1,0.3,22.5,120
Груши|pears|57,0.4,0.1,14.8,170
Апельсины|oranges|47,0.9,0.1,11.7,160
Мандарины|tangerines|50,0.8,0.3,12.3,160
Виноград|grapes
Арбуз|watermelon slices
Дыня|melon slices
Клубника|strawberries
Малина|raspberries
Черника|blueberries
Вишня, черешня|cherries|60,1,0.3,14,120
Персики|peaches|41,0.9,0.3,9.5,150
Сливы|plums|46,0.7,0.3,11.2,100
Абрикосы, урюк|apricots|47,1.4,0.4,10.5,120
Киви|kiwi fruit
Ананас|pineapple
Манго|mango
Гранат|pomegranate
Хурма|persimmon
Лимон|lemon slices|29,1.1,0.3,6,20
Фруктовая тарелка|fruit platter, mixed fruit|55,0.7,0.2,13.2,250
Авокадо|avocado
Курага|dried apricots
Изюм|raisins
Финики|dates
Орехи|mixed nuts, walnuts, almonds|610,19,54,18,30
Фисташки|pistachios
Арахис|peanuts
Семечки подсолнечника|sunflower seeds
Огурцы|cucumbers|15,0.8,0.1,2.8,100
Помидоры|tomatoes|19,0.9,0.2,3.7,120
Редис|radishes|20,1.2,0.1,3.4,80
Зелень|fresh herbs, dill, parsley, green onions|36,2.8,0.5,5.5,20
Мёд|honey in a bowl
Варенье|berry jam in a bowl
Сгущёнка|condensed milk
Шоколад|chocolate bar|545,7,33,55,25
Конфеты|assorted chocolate candies in wrappers|480,4.5,22,65,30
Печенье|cookies, biscuits
Пряник|gingerbread cookies
Вафли|wafers
Халва|halva
Пахлава|baklava
Зефир|zefir marshmallow
Сушки, баранки|sushki, small ring-shaped dry bagels|340,10.5,1.5,71,40
Хворост|khvorost, crispy fried pastry ribbons with sugar|450,7,23,54,50
Торт медовик|honey layer cake medovik
Торт наполеон|napoleon layer cake
Торт бисквитный|sponge cream cake slice|350,4.5,17,45,120
Торт шоколадный|chocolate cake|375,5,17,51,120
Чизкейк|cheesecake
Кекс, маффин|muffin, cupcake|370,5.5,17,49,80
Эклер|eclair|330,5.5,20,32,70
Пончик|donuts
Тирамису|tiramisu|290,5,18,27,130
Мороженое|ice cream|225,3.5,14.5,21,90
Кофе чёрный|cup of black coffee
Капучино|cappuccino with milk foam
Латте|latte in a glass
Какао|cup of cocoa or hot chocolate|78,3.2,2.8,10.5,250
Кола|glass or bottle of cola
Сок|glass of fruit juice|46,0.4,0.1,11,250
Компот|kompot, fruit drink in a glass
Лимонад, мохито|lemonade with ice and mint|42,0,0,10.5,300
Смузи|fruit smoothie|60,1.2,0.6,12.8,300
Молочный коктейль|milkshake|110,3.3,4,15.5,300
Чипсы|potato chips
Попкорн|popcorn
Сухарики|croutons snack
Майонез|mayonnaise sauce in a bowl
Кетчуп, томатный соус|ketchup or tomato sauce in a bowl|90,1.4,0.3,20.5,30
Протеиновый батончик|protein bar
Фалафель|falafel
Тако|tacos
Буррито|burrito
Начос|nachos with cheese|300,8,17,29,200|x
Вафли бельгийские|Belgian waffles with toppings|300,6.5,14,37.5,150
Панкейки|American pancakes with syrup|230,6,8,33.5,180
Капрезе|caprese salad|160,9,12.5,3,200
Паэлья|paella|150,8,5,18.5,350|x
Ризотто|risotto|145,4,5,21,300
Стейк из тунца|tuna steak|150,28,3.5,0,180|x
Гёдза|gyoza|215,9,10,22,180
Дим-самы|dim sum dumplings in a steamer|190,8.5,7.5,22,200
Спринг-роллы|fried spring rolls|230,6,12,25,150
Курица карри|chicken curry with rice|135,8.5,5,14,350
Яйца бенедикт|eggs benedict|230,11,16,11,230|x
Кесадилья|quesadilla|255,14.5,13,20,200
Рыба с картофелем фри|fish and chips|230,9.5,12,22,350|x
Луковые кольца|onion rings|330,4.5,18,38,120
Чесночный хлеб|garlic bread|330,8.5,14.5,42,80
Брускетта|bruschetta|190,5.5,7.5,25,120
Пибимпап|bibimbap|135,6.5,4.5,17,400
Панна-котта|panna cotta|230,3,17,17,130|x
Крем-брюле|creme brulee|290,4,22,19,120|x
Чуррос|churros|400,5,22,46,90|x
Устрицы|oysters|70,8,2.3,4.2,120|x
Мидии|mussels|110,14.5,3.5,5,200|x
Кальмары кольцами|fried calamari rings|210,14.5,10.5,14.5,150|x
Севиче|ceviche|85,13,1.8,4.3,180|x
Улитки|escargots|220,14,17,3,100|x
Гребешки|scallops|140,18,5.5,4,120|x
Креветки с кукурузной кашей|shrimp and grits|150,9.5,7,12,250|x
Крабовые котлеты|crab cakes|195,15,11,9,140|x
Фуа-гра|foie gras|445,11,43,4,60|x
Тартар|beef tartare|175,18,10.5,2,150|x
Не еда|an empty plate; a table without food; a random object, not food|0,0,0,0,0
`;

export interface Dish extends Food { en: string[]; rare: boolean }
export const DISHES: Dish[] = DISHES_RAW.trim().split('\n').map((line) => {
  const [name, en, nums, rare] = line.split('|');
  const base = FOODS.find((f) => f.name === name);
  if (!nums && !base) throw new Error(`Нет калорийности: ${name}`);
  const [kcal, p, f, c, portion] = nums ? nums.split(',').map(Number) : [];
  return { name, en: en.split('; '), rare: rare === 'x', per100: nums ? { kcal, p, f, c } : base!.per100, portion: nums ? portion : base!.portion };
});
