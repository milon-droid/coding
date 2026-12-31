"""Соответствие классов наборов фото и блюд из src/data/dishes.ts. Первое имя — ответ, остальные тоже считаются верными."""
CAFD = {
 "achichuk": ["Салат ачичук", "Салат из огурцов и помидоров"], "airan-katyk": ["Кефир, айран", "Йогурт"], "asip": ["Карта, шужук"],
 "bauyrsak": ["Баурсаки"], "beshbarmak-w-kazy": ["Бешбармак"], "beshbarmak-wo-kazy": ["Бешбармак"], "chak-chak": ["Чак-чак"],
 "cheburek": ["Чебурек"], "doner-lavash": ["Донер"], "doner-nan": ["Донер"], "hvorost": ["Хворост"], "irimshik": ["Иримшик"],
 "kattama-nan": ["Шелпек", "Лепёшка тандырная"], "kazy-karta": ["Казы", "Карта, шужук"], "kurt": ["Курт"], "kuyrdak": ["Куырдак"],
 "kymyz-kymyran": ["Кумыс", "Шубат"], "lagman-fried": ["Лагман жареный (цомян)", "Лагман"], "lagman-w-soup": ["Лагман"], "lagman-wo-soup": ["Лагман", "Лагман жареный (цомян)"],
 "manty": ["Манты", "Манты с тыквой"], "naryn": ["Нарын"], "nauryz-kozhe": ["Наурыз-коже"], "orama": ["Ханум"], "plov": ["Плов с бараниной", "Плов с курицей"],
 "samsa": ["Самса с мясом", "Самса с тыквой"], "shashlyk-chicken": ["Шашлык куриный"], "shashlyk-kuskovoi": ["Шашлык из баранины", "Шашлык из говядины"],
 "shashlyk-minced-meat": ["Люля-кебаб"], "shelpek": ["Шелпек"], "shorpa": ["Шурпа", "Сорпа"], "soup-plain": ["Сорпа", "Шурпа"], "sushki": ["Сушки, баранки"],
 "suzbe": ["Творог", "Сметана"], "taba-nan": ["Лепёшка тандырная"], "talkan-zhent": ["Жент", "Талкан"], "tushpara-fried": ["Пельмени жареные"],
 "tushpara-w-soup": ["Чучвара, пельмени в бульоне"], "tushpara-wo-soup": ["Пельмени отварные"],
}
_S = """achichuk=Салат ачичук,Салат из огурцов и помидоров;airan-katyk=Кефир, айран|Йогурт;apple=Яблоки;apricot=Абрикосы, урюк;asip=Карта, шужук;avocado=Авокадо;baklava=Пахлава;banana=Бананы;bauyrsak=Баурсаки;beans=Фасоль, лобио;beef shashlyk=Шашлык из баранины|Шашлык из говядины;beshbarmak=Бешбармак;blueberry=Черника;boiled eggs=Яйцо варёное;boiled meat=Мясо отварное|Баранина на кости;borsch=Борщ;bread=Хлеб белый|Хлеб ржаной;buckwheat=Гречка отварная|Гречка с мясом;butter=Каймак, сливочное масло;chak-chak=Чак-чак;cheburek=Чебурек;cheese=Сыр|Сыр белый, брынза;cherry=Вишня, черешня;chicken shashlyk=Шашлык куриный;chips=Чипсы;chocolate=Шоколад|Конфеты;cinnabons=Булочка с корицей;coffee=Кофе чёрный|Капучино|Латте;condensed milk=Сгущёнка;cooked eggplant=Баклажан жареный|Баклажаны острые|Баклажаны с помидором, майонезом и чесноком|Рулетики из баклажанов;cookies=Печенье;corn=Кукуруза варёная;crepe=Блины;crepe w filling=Блины с мясом|Блины;croissant=Круассан;cucumber=Огурцы|Свежие овощи;cutlet=Котлеты мясные|Котлеты куриные|Котлеты рыбные;dates=Финики;doner-lavash=Донер;doner-nan=Донер;french fries=Картофель фри;fried eggs=Яичница;fried fish=Рыба жареная;grapes=Виноград;hachapuri=Хачапури|Хачапури по-аджарски;hamburger=Бургер|Чизбургер|Чикенбургер;hinkali=Хинкали;honey=Мёд;hot dog=Хот-дог;hummus=Хумус;hvorost=Хворост;ice-cream=Мороженое;irimshik=Иримшик;jam=Варенье;juice=Сок;karta=Карта, шужук;kattama-nan=Шелпек|Лепёшка тандырная;kazy-karta=Казы|Карта, шужук;kiwi=Киви;kurt=Курт;kuyrdak=Куырдак;kymyz-kymyran=Кумыс|Шубат;lagman-fried=Лагман жареный (цомян)|Лагман;lagman-w-soup=Лагман;lavash=Лаваш;lemon=Лимон;mandarin=Мандарины|Апельсины;mango=Манго;manty=Манты|Манты с тыквой;mashed potato=Картофельное пюре;melon=Дыня;milk=Молоко;minced meat shashlyk=Люля-кебаб;mixed nuts=Орехи;muffin=Кекс, маффин;naryn=Нарын;nauryz-kozhe=Наурыз-коже;noodles soup=Суп куриный с лапшой|Кеспе|Рамен;nuggets=Наггетсы куриные;okroshka=Окрошка;olivie=Салат оливье;onion rings=Луковые кольца;orama=Ханум;orange=Апельсины|Мандарины;pancakes=Панкейки|Оладьи;peach=Персики;peanut=Арахис;pear=Груши;persimmon=Хурма;pickled cabbage=Квашеная капуста|Кимчи;pickled cucumber=Соленья;pineapple=Ананас;pistachio=Фисташки;pizza=Пицца;plov=Плов с бараниной|Плов с курицей;plum=Сливы;pomegranate=Гранат;radish=Редис;raspberry=Малина;ribs=Рёбра;rice=Рис отварной|Рис с овощами;samsa=Самса с мясом|Самса с тыквой;sandwich=Сэндвич;sausages=Сосиски|Колбаса копчёная|Колбаса варёная;shelpek=Шелпек;shorpa=Шурпа|Сорпа;soup-plain=Сорпа|Шурпа;strawberry=Клубника;sushi=Суши, роллы;sushki=Сушки, баранки;suzbe=Творог|Сметана;syrniki=Сырники;taba-nan=Лепёшка тандырная;talkan-zhent=Жент|Талкан;tea=Чай без сахара|Чай с молоком;tomato=Помидоры|Свежие овощи;tomato-cucumber-salad=Салат из огурцов и помидоров|Салат ачичук;tushpara-fried=Пельмени жареные;tushpara-w-soup=Чучвара, пельмени в бульоне;tushpara-wo-soup=Пельмени отварные;vareniki=Вареники с картофелем|Вареники с творогом;waffles=Вафли бельгийские|Вафли;watermelon=Арбуз;wings=Крылышки куриные"""
# В именах блюд бывают запятые, поэтому варианты разделяет «|».
CAFSD = {k: v.split("|") for k, v in (x.split("=") for x in _S.replace("Салат ачичук,Салат", "Салат ачичук|Салат").split(";"))}

_F = """baby_back_ribs=Рёбра;baklava=Пахлава;beef_tartare=Тартар;beet_salad=Салат из свёклы|Винегрет;bibimbap=Пибимпап;breakfast_burrito=Буррито;bruschetta=Брускетта;caesar_salad=Салат цезарь с курицей;caprese_salad=Капрезе;ceviche=Севиче;cheesecake=Чизкейк;cheese_plate=Сыр;chicken_curry=Курица карри;chicken_quesadilla=Кесадилья;chicken_wings=Крылышки куриные;chocolate_cake=Торт шоколадный;churros=Чуррос;club_sandwich=Сэндвич;crab_cakes=Крабовые котлеты;creme_brulee=Крем-брюле;cup_cakes=Кекс, маффин;donuts=Пончик;dumplings=Дим-самы|Гёдза;eggs_benedict=Яйца бенедикт;escargots=Улитки;falafel=Фалафель;filet_mignon=Стейк говяжий;fish_and_chips=Рыба с картофелем фри;foie_gras=Фуа-гра;french_fries=Картофель фри;french_toast=Гренки, тосты;fried_calamari=Кальмары кольцами;fried_rice=Жареный рис;garlic_bread=Чесночный хлеб;greek_salad=Салат греческий;grilled_salmon=Лосось запечённый;gyoza=Гёдза;hamburger=Бургер|Чизбургер;hot_dog=Хот-дог;hummus=Хумус;ice_cream=Мороженое;lasagna=Лазанья;macaroni_and_cheese=Макароны с сыром;miso_soup=Суп овощной|Уха;mussels=Мидии;nachos=Начос;omelette=Омлет;onion_rings=Луковые кольца;oysters=Устрицы;paella=Паэлья;pancakes=Панкейки;panna_cotta=Панна-котта;pho=Фо-бо;pizza=Пицца;pork_chop=Свинина жареная;ramen=Рамен;risotto=Ризотто;samosa=Самса с мясом;scallops=Гребешки;seaweed_salad=Салат фунчоза;shrimp_and_grits=Креветки с кукурузной кашей;spaghetti_bolognese=Паста болоньезе;spaghetti_carbonara=Паста карбонара;spring_rolls=Спринг-роллы;steak=Стейк говяжий;sushi=Суши, роллы;tacos=Тако;tiramisu=Тирамису;tuna_tartare=Тартар;waffles=Вафли бельгийские"""
FOOD101 = {k: v.split("|") for k, v in (x.split("=") for x in _F.split(";")) if k not in ("miso_soup", "seaweed_salad", "samosa", "tuna_tartare")}

# Виды одного блюда, которые наборы фото не различают: вид внутри семейства выбирают текстовые описания.
FAMILIES = [x.split("|") for x in """Котлеты мясные|Котлеты куриные|Котлеты рыбные
Баклажан жареный|Баклажаны острые|Баклажаны с помидором, майонезом и чесноком|Рулетики из баклажанов
Манты|Манты с тыквой
Самса с мясом|Самса с тыквой
Плов с бараниной|Плов с курицей
Шашлык из баранины|Шашлык из говядины
Гречка отварная|Гречка с мясом
Сосиски|Колбаса копчёная|Колбаса варёная
Вареники с картофелем|Вареники с творогом
Чай без сахара|Чай с молоком
Кофе чёрный|Капучино|Латте
Хачапури|Хачапури по-аджарски
Бургер|Чизбургер|Чикенбургер
Хлеб белый|Хлеб ржаной
Сыр|Сыр белый, брынза
Шоколад|Конфеты
Рис отварной|Рис с овощами
Мясо отварное|Баранина на кости
Творог|Сметана
Жент|Талкан
Кумыс|Шубат
Салат из свёклы|Винегрет""".split("\n")]
