// ---- Gear: 8 items, 4 tiers each (0 Basic, 1 Medium, 2 High, 3 Premium) ----
// Tier -1 means not owned yet. Knife, basket, boots and raincoat start at Basic.
const TIER_NAMES=['Basic','Medium','High','Premium'];
const GEAR=[
 {id:'knife',name:'Knife',tiers:[
  {name:'Old kitchen knife',price:0,desc:'Cutting takes 5 min. A clumsy cut damages 1 mushroom in 10.',cut:5,bonus:0,dmg:.1,life:30,sharpen:5},
  {name:'Folding forager\'s knife',price:60,desc:'Cutting takes 4 min. Clean cuts.',cut:4,bonus:0,dmg:0,life:45,sharpen:8},
  {name:'Forager\'s knife with brush',price:220,desc:'Cutting takes 3 min. Mushrooms sell for 10% more.',cut:3,bonus:.10,dmg:0,life:60,sharpen:12},
  {name:'Hand-forged carbon knife',price:650,desc:'Cutting takes 2 min. Mushrooms sell for 15% more.',cut:2,bonus:.15,dmg:0,life:90,sharpen:20}]},
 {id:'basket',name:'Basket',tiers:[
  {name:'Small wicker basket',price:0,desc:'12 places.',slots:12,sb:0,sep:false},
  {name:'Wicker basket',price:70,desc:'15 places.',slots:15,sb:0,sep:false},
  {name:'Large basket with a divider',price:240,desc:'18 places. The "Not sure" side is separate, so a deadly mushroom there cannot spoil your catch.',slots:18,sb:0,sep:true},
  {name:'Chestnut basket with a lid',price:700,desc:'22 places, separate "Not sure" side, and mushrooms keep 1 day longer.',slots:22,sb:1,sep:true}]},
 {id:'loupe',name:'Loupe',tiers:[
  {name:'Magnifying glass 3×',price:25,desc:'Adds a "Loupe" check that shows a close-up detail. 3 min.',lens:3},
  {name:'Hand lens 10×',price:90,desc:'The close-up takes 1 min.',lens:1},
  {name:'Lit loupe 20×',price:260,desc:'The close-up is instant, and flipping or sniffing takes 1 min.',lens:0},
  {name:'Pocket microscope 60×',price:900,desc:'Instant close-up, and a spore print takes 10 min instead of 45.',lens:0}]},
 {id:'brush',name:'Brush',tiers:[
  {name:'Paintbrush',price:15,desc:'Clean mushrooms sell for 3% more.',bonus:.03},
  {name:'Boar bristle brush',price:50,desc:'Clean mushrooms sell for 6% more.',bonus:.06},
  {name:'Two-ended brush',price:150,desc:'Clean mushrooms sell for 10% more.',bonus:.10},
  {name:'Brush set in a leather roll',price:400,desc:'Clean mushrooms sell for 15% more.',bonus:.15}]},
 {id:'compass',name:'Compass',tiers:[
  {name:'Simple compass',price:30,desc:'A compass strip shows which way you face.'},
  {name:'Compass and trail map',price:100,desc:'A small map with the trails, the cabin and you.'},
  {name:'Field map',price:300,desc:'The map remembers where you found each species before.'},
  {name:'Forager\'s map notebook',price:850,desc:'The map also circles the area where a rare mushroom is up today.'}]},
 {id:'boots',name:'Boots',tiers:[
  {name:'Rubber boots',price:0,desc:'Normal pace. Rain slows you 10%.',speed:1,rainSlow:.9},
  {name:'Hiking boots',price:80,desc:'10% faster. Rain slows you 10%.',speed:1.1,rainSlow:.9},
  {name:'Waterproof boots',price:250,desc:'18% faster, also in rain and mud.',speed:1.18,rainSlow:1},
  {name:'Light trail boots',price:750,desc:'25% faster, also in rain and mud.',speed:1.25,rainSlow:1}]},
 {id:'raincoat',name:'Raincoat',tiers:[
  {name:'Old jacket',price:0,desc:'On rainy days you head home early: the day is 20% shorter.',rainCut:.2,slots:0},
  {name:'Poncho',price:40,desc:'Rainy days are 10% shorter.',rainCut:.1,slots:0},
  {name:'Waterproof jacket',price:200,desc:'Rain no longer shortens the day.',rainCut:0,slots:0},
  {name:'Waxed field jacket',price:600,desc:'Rain does not shorten the day, and its pockets hold 2 more mushrooms.',rainCut:0,slots:2}]},
 {id:'camera',name:'Camera',tiers:[
  {name:'Old phone',price:50,desc:'Take photos of mushrooms (P). A nature magazine buys good ones.',mult:1,cap:2},
  {name:'Compact camera',price:180,desc:'Sharper photos: worth 30% more, up to 3 stars.',mult:1.3,cap:3},
  {name:'Camera with macro lens',price:500,desc:'Gills and pores in focus: photos worth 70% more.',mult:1.7,cap:3},
  {name:'Macro kit with ring light',price:1200,desc:'Full marks in fog and at dusk, photos worth 120% more.',mult:2.2,cap:3}]},
];
const GEARI=Object.fromEntries(GEAR.map(g=>[g.id,g]));
const GEAR_START={knife:0,basket:0,boots:0,raincoat:0,loupe:-1,brush:-1,compass:-1,camera:-1};
// Medium and High need knowledge; Premium needs the item's own challenge and the travelling merchant.
const TIER_REQ=[null,{know:100},{know:400,species:12}];
const PREMIUM_CHAL={
 knife:{label:'Master 10 recipes',get:()=>Object.keys(S.cooked).length,need:10},
 basket:{label:'Bring home 3 full baskets in a row with no mistakes',get:()=>S.st.cleanFull||0,need:3},
 loupe:{label:'Name 30 mushrooms correctly',get:()=>S.st.named||0,need:30},
 brush:{label:'Sell 100 fresh mushrooms',get:()=>S.st.rawSold||0,need:100},
 compass:{label:'Find 3 rare mushrooms',get:()=>S.st.rare||0,need:3},
 boots:{label:'Walk 50 km',get:()=>Math.floor((S.st.walked||0)/1000),need:50},
 raincoat:{label:'Forage on 5 rainy days',get:()=>S.st.rainDays||0,need:5},
 camera:{label:'Sell 10 photos',get:()=>S.st.photosSold||0,need:10},
};
const MERCHANT_EVERY=7, PHOTOS_PER_DAY=3;
// What a loupe shows up close: one checked field mark per species.
const LENS={
 chanterelle:'Blunt, forked ridges run down the stem. There are no true, thin gills.',
 false_chanterelle:'True gills: thin, crowded, bright orange and forked many times.',
 parasol:'Brown scales on a paler, fibrous cap. The double ring slides up and down the stem.',
 dapperling:'Small cap with pinkish-brown scales in rings. Only a faint ring zone on the stem.',
 porcini:'Small white pores, yellow-green with age. A fine white net on the upper stem.',
 bitter_bolete:'Pinkish pores and a coarse, dark brown net on the stem.',
 devils_bolete:'Red pores and a red net on a swollen stem.',
 field:'Free gills, pink in young caps, later chocolate brown. No sac at the base.',
 yellow_stainer:'A scratch on the cap edge or the stem base turns chrome yellow within seconds.',
 death_cap:'Fine dark radial fibres on the olive cap. White, free gills. A loose sac at the base.',
 destroying_angel:'White all over, with white free gills, a shaggy stem and a sac at the base.',
 fly_agaric:'The white warts are scraps of the veil that wrapped the young mushroom. White free gills.',
 morel:'Irregular honeycomb pits. The cap is hollow and joined to the stem at its base.',
 false_morel:'A brain-like, lobed cap with folds, not pits. Inside it is chambered, not one hollow.',
 st_georges:'Very crowded white to cream gills.',
 fibrecap:'Radiating fibres on the cap, often splitting at the edge.',
 hedgehog:'Small soft spines under the cap instead of gills or pores.',
 saffron_milkcap:'Cut gills ooze carrot-orange milk. Bruises slowly turn green.',
 woolly_milkcap:'A shaggy, woolly cap edge. Cut gills ooze white milk.',
 woodtuft:'Two-toned cap that dries from the centre. The stem is scaly below the ring.',
 funeral_bell:'The stem below the ring has silvery fibres, not scales.',
 webcap:'Rusty, fibrous cap. Young caps have a cobweb-like veil of threads under the cap.',
};
