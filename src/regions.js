// Forest regions on the world map. Names are invented; each is inspired by a real European forest type.
// A region opens with total knowledge earned plus Mushroom Stars from the forest before it (6 of its 10).
// Only the first forest is playable so far.
const REGIONS=[
 {id:'hollowmere',name:'Hollowmere Wood',type:'Mixed beech and oak woodland',kind:'broadleaf',x:190,y:455,know:0,playable:true,
  blurb:'Your home forest. Beech, oak and birch around open meadows, with the cabin at the edge of the trees.',
  species:'Porcini, chanterelles, parasols and their dangerous doubles.'},
 {id:'pinecrest',name:'Pinecrest Heath',type:'Scots pine and heather on sandy soil',kind:'pine',x:400,y:365,know:800,stars:6,
  blurb:'Dry, sunny pine heath. Slippery jacks and saffron milkcaps hide in the needles, and so does the deadly fool\'s webcap.',
  species:'Pine boletes, milkcaps, webcaps.'},
 {id:'fenwillow',name:'Fenwillow Marsh',type:'Alder and birch wetland',kind:'marsh',x:285,y:175,know:1800,stars:6,
  blurb:'Boardwalks over wet ground. Birch boletes, alder specialists and mushrooms that only fruit after long rain.',
  species:'Birch boletes, alder rollrims, marsh-loving brittlegills.'},
 {id:'mossgrave',name:'Mossgrave Spruce',type:'Mountain spruce forest',kind:'spruce',x:570,y:205,know:3500,stars:6,
  blurb:'Cold, mossy slopes under dark spruce. Rich in porcini, but the hardest look-alikes live here too.',
  species:'Spruce porcini, hedgehogs, deadly webcaps and galerinas.'},
 {id:'stonewhistle',name:'Stonewhistle Karst',type:'Oak and hornbeam on limestone karst',kind:'karst',x:735,y:410,know:5500,stars:6,
  blurb:'Warm limestone hills with sinkholes and scrub oak. Summer species and rare southern boletes.',
  species:'Summer boletes, Caesar\'s mushroom, rare southern species.'},
 {id:'oldcrown',name:'Old Crown Primeval',type:'Old-growth beech and fir reserve',kind:'primeval',x:860,y:175,know:8000,stars:6,
  blurb:'An untouched primeval reserve. Many species here are protected: you may only photograph them for your atlas.',
  species:'Protected and red-listed species, photo only.'},
];
const REGION_PATH=['hollowmere','pinecrest','fenwillow','mossgrave','stonewhistle','oldcrown'];
const STARS_NEED=6;
// The 10 Mushroom Stars of each forest. test(S) reads the save; once earned a star is kept.
const STARS={hollowmere:[
 {id:'learn10',name:'Field notes',desc:'Learn 10 species',test:S=>Object.keys(S.known).length>=10},
 {id:'learnall',name:'Full atlas',desc:'Learn all 22 species of this forest',test:S=>Object.keys(S.known).length>=22},
 {id:'named10',name:'Name caller',desc:'Name 10 finds correctly',test:S=>(S.st.named||0)>=10},
 {id:'rare',name:'Lucky eye',desc:'Find a rare species and sort it right',test:S=>(S.st.rare||0)>=1},
 {id:'clean',name:'Clean basket',desc:'Fill your basket with no mistakes',test:S=>(S.st.cleanFull||0)>=1},
 {id:'cook5',name:'Home cook',desc:'Cook 5 different dishes',test:S=>Object.keys(S.cooked).filter(k=>RECI[k]&&!PRESERVE.has(RECI[k].kind)).length>=5},
 {id:'preserve',name:'Winter store',desc:'Dry, pickle or powder a harvest',test:S=>Object.keys(S.cooked).some(k=>RECI[k]&&PRESERVE.has(RECI[k].kind))},
 {id:'photo3',name:'Nature photographer',desc:'Sell 3 photos to the magazine',test:S=>(S.st.photosSold||0)>=3},
 {id:'rain',name:'Rain walker',desc:'Forage through a rainy day',test:S=>(S.st.rainDays||0)>=1},
 {id:'know1000',name:'Seasoned forager',desc:'Reach 1,000 knowledge',test:S=>S.total>=1000},
]};
