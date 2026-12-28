// ---- Economy data: raw prices, shelf life, recipes ----
// Raw mushrooms: base market price in coins and how many days they keep before going bad.
const RAW = {
  chanterelle:{price:6,shelf:5}, porcini:{price:12,shelf:3}, parasol:{price:5,shelf:2},
  field:{price:4,shelf:2}, morel:{price:15,shelf:2}, st_georges:{price:8,shelf:3},
  hedgehog:{price:6,shelf:4}, saffron_milkcap:{price:5,shelf:2}, woodtuft:{price:3,shelf:2},
};
// Real European dishes and preserves. ing: species id -> count, or any:n for any edible raw mushroom,
// or a recipe id (for preserves made from other preserves). kind decides the icon and shelf life:
// plate/bowl = cooked dish (keeps 2 days), jar/dried/powder = preserve (never goes bad).
const RECIPES = [
 {id:'eierschwammerl',name:'Chanterelles with scrambled eggs',origin:'Austria',local:'Eierschwammerl mit Ei',ing:{chanterelle:2},val:26,kind:'plate',sauce:'#f3d46a'},
 {id:'champignons_toast',name:'Field mushrooms on toast',origin:'Britain',ing:{field:2},val:16,kind:'plate',sauce:'#c89a5a'},
 {id:'parasol_schnitzel',name:'Breaded parasol caps',origin:'Central Europe',local:'Pohane sunčanice',ing:{parasol:2},val:20,kind:'plate',sauce:'#d9a04a'},
 {id:'risotto_porcini',name:'Porcini risotto',origin:'Italy',local:'Risotto ai porcini',ing:{porcini:2},val:40,kind:'plate',sauce:'#efe2bf'},
 {id:'hedgehog_saute',name:'Hedgehog mushrooms in butter',origin:'France',local:'Pieds-de-mouton sautés',ing:{hedgehog:2},val:24,kind:'plate',sauce:'#e9c060'},
 {id:'stgeorge_omelette',name:"St George's mushroom omelette",origin:'England',ing:{st_georges:2},val:30,kind:'plate',sauce:'#f1d77a'},
 {id:'morilles_creme',name:'Morels in cream',origin:'France',local:'Morilles à la crème',ing:{morel:2},val:48,kind:'plate',sauce:'#f4ecd6'},
 {id:'stockschwamm_suppe',name:'Sheathed woodtuft soup',origin:'Germany',local:'Stockschwämmchensuppe',ing:{woodtuft:3},val:18,kind:'bowl',sauce:'#c9a46a'},
 {id:'kulajda',name:'Kulajda',origin:'Czechia',note:'Creamy dill soup with potatoes, egg and mushrooms',ing:{any:2},val:22,kind:'bowl',sauce:'#efe6c8'},
 {id:'gombapaprikas',name:'Mushroom paprikash',origin:'Hungary',local:'Gombapaprikás',ing:{porcini:1,any:2},val:38,kind:'bowl',sauce:'#d0582e'},
 {id:'duxelles',name:'Duxelles',origin:'France',note:'Finely chopped mushrooms cooked down with shallots and butter',ing:{any:3},val:24,kind:'bowl',sauce:'#5a4430'},
 {id:'ryzhiki',name:'Salted saffron milkcaps',origin:'Russia and Poland',local:'Solyonye ryzhiki',ing:{saffron_milkcap:3},val:30,kind:'jar',sauce:'#e0782e'},
 {id:'dried_porcini',name:'Dried porcini',origin:'All of Europe',ing:{porcini:1},val:20,kind:'dried',sauce:'#a77a46'},
 {id:'dried_morels',name:'Dried morels',origin:'All of Europe',ing:{morel:1},val:26,kind:'dried',sauce:'#6a4a2e'},
 {id:'dried_parasol',name:'Dried parasol caps',origin:'Central Europe',ing:{parasol:1},val:9,kind:'dried',sauce:'#b89468'},
 {id:'dried_field',name:'Dried field mushrooms',origin:'All of Europe',ing:{field:1},val:8,kind:'dried',sauce:'#8a6a4a'},
 {id:'porcini_powder',name:'Porcini powder',origin:'Italy',note:'Dried porcini ground to a fragrant powder for sauces and stock',ing:{dried_porcini:2},val:52,kind:'powder',sauce:'#9a7044'},
];
const RECI = Object.fromEntries(RECIPES.map(r=>[r.id,r]));
const PRESERVE = new Set(['jar','dried','powder']);
const DISH_SHELF = 2;
// Running costs of the cabin. Electricity adds up every night and is billed every few days; the stove burns firewood.
const POWER = {light:1, dryer:3, billEvery:4, reconnect:5};// coins per night (dryer: per batch)
const WOOD = {start:6, bundle:5, price:5, max:20};// logs; a cooked dish burns one
// Cabin upgrades: level 0 is what you start with. Levels 1 and 2 need the same knowledge as Medium and High gear.
const HOME_UP = {
 fridge:{name:'Fridge',levels:[
  {name:'Small old fridge',price:0,desc:'10 places. Food ages half as fast. 2 coins a night.',slots:10,rate:.5,power:2},
  {name:'Tall fridge',price:120,desc:'18 places. Food ages half as fast. Still 2 coins a night.',slots:18,rate:.5,power:2},
  {name:'Large cold fridge',price:380,desc:'26 places. Food ages four times slower. 3 coins a night.',slots:26,rate:.25,power:3}]},
 stove:{name:'Stove',levels:[
  {name:'Old iron stove',price:0,desc:'Each cooked dish burns one log.',bonus:0,perLog:1,warm:false},
  {name:'Enamel range with a warming shelf',price:150,desc:'Even heat: cooked dishes are worth 10% more.',bonus:.1,perLog:1,warm:false},
  {name:'Tiled masonry stove',price:450,desc:'Cooked dishes are worth 20% more, one log cooks two dishes, and the string dries at full speed in rain and fog.',bonus:.2,perLog:2,warm:true}]},
 shelf:{name:'Pantry',levels:[
  {name:'One old bookcase',price:0,desc:'20 places.',slots:20,rate:1},
  {name:'Second bookcase',price:60,desc:'36 places.',slots:36,rate:1},
  {name:'Full larder',price:240,desc:'60 places: long wall shelves, and cool stone crocks that make shelf food age 25% slower.',slots:60,rate:.75}]},
};
const FLOOR_RATE = 2;// food that does not fit on the shelves stands in a crate and ages twice as fast
const RACK_SLOTS = 6, DRYER_SLOTS = 6, RACK_NIGHTS = 2;
const START_COINS = 20, HOSPITAL_BILL = 40, DOCTOR_BILL = 10, FIRST_COOK_KNOW = 15;
