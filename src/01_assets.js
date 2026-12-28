// ---- Asset loading with real progress ----
const isTouch=matchMedia('(pointer:coarse)').matches||('ontouchstart' in window);
const ASSET={tex:{},models:{},env:{},atlas:{},img:{},species:{}};
const loadBar=(()=>{const el=document.getElementById('loadfill'),tx=document.getElementById('loadtxt');let done=0,total=0;
  return{add(n){total+=n;},tick(label){done++;if(el)el.style.width=(done/total*100).toFixed(1)+'%';if(tx)tx.textContent=`Loading the forest… ${done} / ${total}`;}};})();
const texLoader=new THREE.TextureLoader();
function loadTex(name,{srgb=true,repeat=true}={}){
  return new Promise((res,rej)=>texLoader.load(`assets/tex/${name}.webp`,t=>{t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;loadBar.tick(name);res(t);},undefined,rej));
}
function loadImg(name){return new Promise((res,rej)=>{const im=new Image();im.onload=()=>{loadBar.tick(name);res(im);};im.onerror=rej;im.src=`assets/tex/${name}.webp`;});}
const gltfLoader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function binURL(path){const r=await fetch(path+'.b64.txt');if(!r.ok)throw new Error('load '+path);const t=(await r.text()).trim();const b=atob(t);const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return URL.createObjectURL(new Blob([u]));}
function loadModel(id){return binURL(`assets/models/${id}.glb`).then(u=>gltfLoader.loadAsync(u)).then(g=>{loadBar.tick(id);return g.scene;});}
function loadHDR(name){return binURL(`assets/env/${name}.hdr`).then(u=>new HDRLoader().loadAsync(u)).then(t=>{t.mapping=THREE.EquirectangularReflectionMapping;loadBar.tick(name);return t;});}
const GROUNDS=['ground_meadow','ground_leaves','ground_needles','ground_mud'];
const BARKS=['bark_pine','bark_oak'];
const ATLASES=['leaf_fir','leaf_oak','leaf_oak_autumn','leaf_birch','leaf_birch_autumn','leaf_spring'];
// Species models built from a reference image by pipeline/refmodel.mjs (see PIPELINE.md). A species without one
// falls back to the procedural builder in 05_mushrooms.js.
const SPECIES_MODELS=['chanterelle','porcini','parasol','false_chanterelle','dapperling','bitter_bolete','devils_bolete','field','yellow_stainer','death_cap','destroying_angel','fly_agaric','morel','false_morel','st_georges','fibrecap','hedgehog','saffron_milkcap','woolly_milkcap','woodtuft','funeral_bell','webcap'];
const MODELS=['fern_02','shrub_03','nettle_plant','dandelion_01','rock_moss_set_01','rock_moss_set_02','tree_stump_01','tree_stump_02','dead_tree_trunk','dry_branches_medium_01','hand_left','hand_right'];
// Cabin interior: furniture and wall/floor textures (pipeline/cabin.json)
const ROOM_MODELS=['vintage_day_bed','wooden_table_02','WoodenTable_03','painted_wooden_chair_01','wooden_bookshelf_worn','vintage_oil_lamp','hanging_industrial_lamp','brass_pot_02','brass_pan_01','wicker_basket_01','wooden_crate_02','wooden_axe','handsaw_wood','bench_vice_01','wall_clock','painted_wooden_cabinet','wooden_stool_01'];
const ROOM_TEX=['room_wall','room_floor','room_ceil','room_stone'];
async function loadAll(){
  const jobs=[];
  loadBar.add(GROUNDS.length*3+BARKS.length*3+ROOM_TEX.length*3+ROOM_MODELS.length+ATLASES.length*2+MODELS.length+SPECIES_MODELS.length+1);
  for(const g of GROUNDS){for(const k of['diff','nor','arm'])jobs.push(loadTex(`${g}_${k}`,{srgb:k==='diff'}).then(t=>ASSET.tex[`${g}_${k}`]=t));}
  for(const b of[...BARKS,...ROOM_TEX]){for(const k of['diff','nor','arm'])jobs.push(loadTex(`${b}_${k}`,{srgb:k==='diff'}).then(t=>ASSET.tex[`${b}_${k}`]=t));}
  for(const a of ATLASES){jobs.push(loadImg(a).then(i=>ASSET.img[a]=i));jobs.push(fetch(`assets/tex/${a}.json`).then(r=>r.json()).then(j=>{ASSET.atlas[a]=j;loadBar.tick(a);}));}
  for(const m of[...MODELS,...ROOM_MODELS])jobs.push(loadModel(m).then(s=>ASSET.models[m]=s));
  for(const id of SPECIES_MODELS)jobs.push(loadModel('sp_'+id).then(s=>ASSET.species[id]=s));
  jobs.push(loadHDR('env_sunny').then(t=>ASSET.env.sunny=t));
  await Promise.all(jobs);
}
// overcast sky lighting loads lazily the first time it rains or fogs
let overcastP=null;function getOvercast(){return overcastP||(overcastP=binURL('assets/env/env_overcast.hdr').then(u=>new HDRLoader().loadAsync(u)).then(t=>{t.mapping=THREE.EquirectangularReflectionMapping;return t;}));}
