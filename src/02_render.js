// ---- Renderer, quality tiers, sky, atmosphere and post-processing ----
const QUALITY={
  low:   {name:'Low',   dpr:1,    shadow:1024,shadowR:22,post:false,bloom:false,dof:false,rays:0, grass:.35,plantDist:20,lod:22,trees:.75,aniso:2},
  medium:{name:'Medium',dpr:1.35, shadow:1536,shadowR:30,post:true, bloom:true, dof:false,rays:14,grass:.6, plantDist:28,lod:32,trees:.9, aniso:4},
  high:  {name:'High',  dpr:1.75, shadow:2048,shadowR:40,post:true, bloom:true, dof:true, rays:32,grass:1,  plantDist:42,lod:48,trees:1,  aniso:8},
};
let QK=(()=>{try{const s=localStorage.getItem('forager_quality');if(QUALITY[s])return s;}catch(e){}
  if(isTouch)return (navigator.deviceMemory&&navigator.deviceMemory<=3)?'low':'medium';return 'high';})();
let Q=QUALITY[QK];
const canvas=document.getElementById('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',stencil:false});
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
const maxDpr=()=>Math.min(devicePixelRatio||1,Q.dpr);
let dynScale=1;// dynamic resolution, 0.6..1 of the tier's pixel ratio
function applySize(){renderer.setPixelRatio(maxDpr()*dynScale);renderer.setSize(innerWidth,innerHeight);if(post)post.resize();}
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(68,innerWidth/innerHeight,.05,900);
const pmrem=new THREE.PMREMGenerator(renderer);
const envMaps={};
function setEnv(kind){
  const src=kind==='overcast'?null:ASSET.env.sunny;
  if(kind==='overcast'&&!envMaps.overcast){getOvercast().then(t=>{envMaps.overcast=pmrem.fromEquirectangular(t).texture;if(curEnv==='overcast')scene.environment=envMaps.overcast;});}
  if(!envMaps.sunny)envMaps.sunny=pmrem.fromEquirectangular(ASSET.env.sunny).texture;
  curEnv=kind;scene.environment=envMaps[kind]||envMaps.sunny;
}
let curEnv='sunny';

// Sun with a shadow box that follows the player, snapped to shadow texels to stop shimmering
const sun=new THREE.DirectionalLight(0xfff0d8,3);sun.castShadow=true;scene.add(sun,sun.target);
function setupShadow(){const s=sun.shadow;s.mapSize.set(Q.shadow,Q.shadow);s.map?.dispose();s.map=null;const R=Q.shadowR;
  Object.assign(s.camera,{left:-R,right:R,top:R,bottom:-R,near:1,far:260});s.camera.updateProjectionMatrix();s.bias=-.0004;s.normalBias=.04;s.radius=3;}
setupShadow();
const sunDir=new THREE.Vector3(.4,.6,-.5).normalize();
function placeSun(px,pz){
  const R=Q.shadowR,texel=(2*R)/Q.shadow;
  const c=new THREE.Vector3(Math.round(px/texel)*texel,0,Math.round(pz/texel)*texel);
  sun.target.position.copy(c);sun.position.copy(c).addScaledVector(sunDir,120);
}

// Sky dome: gradient, sun disc and glow, drifting clouds. Output is linear HDR so the sun blooms.
const skyU={sunDir:{value:sunDir},top:{value:new THREE.Color()},horizon:{value:new THREE.Color()},sunCol:{value:new THREE.Color()},
  cloud:{value:.3},cloudCol:{value:new THREE.Color(1,1,1)},time:{value:0},haze:{value:new THREE.Color()}};
const sky=new THREE.Mesh(new THREE.SphereGeometry(800,48,24),new THREE.ShaderMaterial({uniforms:skyU,side:THREE.BackSide,depthWrite:false,fog:false,
  vertexShader:`varying vec3 vDir;void main(){vDir=normalize(position);vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=(projectionMatrix*p).xyww;}`,
  fragmentShader:`uniform vec3 sunDir,top,horizon,sunCol,cloudCol,haze;uniform float cloud,time;varying vec3 vDir;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
  void main(){vec3 d=normalize(vDir);float e=max(d.y,0.);
    vec3 c=mix(horizon,top,pow(e,.55));
    float sd=max(dot(d,sunDir),0.);
    c+=sunCol*(pow(sd,8.)*.25+pow(sd,64.)*.6);
    c+=sunCol*smoothstep(.9994,.9997,sd)*14.*(1.-cloud*.9);
    if(d.y>0.){vec2 uv=d.xz/(d.y+.12)*1.6+vec2(time*.004,time*.0015);
      float k=fbm(uv*1.2);float cov=smoothstep(1.-cloud-.15,1.-cloud+.35,k);
      vec3 cc=cloudCol*(.75+.35*fbm(uv*2.4+3.))+sunCol*pow(sd,6.)*.6;
      c=mix(c,cc,cov*smoothstep(0.,.25,d.y)*.95);}
    c=mix(c,haze,pow(1.-e,6.)*.85);
    if(d.y<0.)c=haze;
    gl_FragColor=vec4(c,1.);}`}));
sky.renderOrder=-10;sky.frustumCulled=false;scene.add(sky);

// ---- Post-processing: scene -> atmosphere (height fog, sun scattering, light shafts) -> depth of field -> bloom -> tone map -> AA
const AtmoShader={uniforms:{tScene:{value:null},tDepth:{value:null},projInv:{value:new THREE.Matrix4()},camWorld:{value:new THREE.Matrix4()},
  camPos:{value:new THREE.Vector3()},sunDir:{value:sunDir},sunCol:{value:new THREE.Color()},fogCol:{value:new THREE.Color()},
  density:{value:.01},falloff:{value:.08},sunUV:{value:new THREE.Vector2()},rays:{value:.5},sunFront:{value:1},time:{value:0},res:{value:new THREE.Vector2()}},
  defines:{RAYS:16},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`uniform sampler2D tScene,tDepth;uniform mat4 projInv,camWorld;uniform vec3 camPos,sunDir,sunCol,fogCol;uniform float density,falloff,rays,sunFront,time;uniform vec2 sunUV,res;varying vec2 vUv;
  vec3 wpos(vec2 uv,float d){vec4 v=projInv*vec4(uv*2.-1.,d*2.-1.,1.);v/=v.w;return (camWorld*v).xyz;}
  float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  void main(){vec4 col=texture2D(tScene,vUv);float d=texture2D(tDepth,vUv).r;
    vec3 wp=wpos(vUv,d);vec3 rd=wp-camPos;float dist=length(rd);rd/=dist;bool sky=d>=.99999;if(sky)dist=600.;
    // exponential height fog, integrated along the view ray
    float fy=rd.y*dist*falloff;float hf=exp(-falloff*max(camPos.y,0.))*(abs(fy)>1e-3?(1.-exp(-fy))/fy:1.);
    float fog=1.-exp(-density*dist*hf);if(sky)fog*=.35;
    float sd=max(dot(rd,sunDir),0.);
    vec3 fc=fogCol+sunCol*(pow(sd,8.)*.35+pow(sd,60.)*.5);
    col.rgb=mix(col.rgb,fc,clamp(fog,0.,1.));
    #if RAYS>0
    // light shafts: march toward the sun on screen and count sky pixels
    vec2 dv=(sunUV-vUv)/float(RAYS);vec2 p=vUv+dv*ign(gl_FragCoord.xy+time*37.);float acc=0.,w=1.;
    for(int i=0;i<RAYS;i++){p+=dv;if(p.x<0.||p.y<0.||p.x>1.||p.y>1.)break;float s=step(.99999,texture2D(tDepth,p).r);acc+=s*w;w*=.95;}
    acc/=float(RAYS)*.5;float fall=pow(max(1.-length((vUv-sunUV)*vec2(res.x/res.y,1.))*.9,0.),2.);
    col.rgb+=sunCol*acc*fall*rays*sunFront*(.35+fog)*.8;
    #endif
    gl_FragColor=col;}`};
const DofShader={uniforms:{tDiffuse:{value:null},tDepth:{value:null},near:{value:.05},far:{value:900},focus:{value:12},range:{value:80},maxR:{value:2.2},res:{value:new THREE.Vector2()}},
  vertexShader:AtmoShader.vertexShader,
  fragmentShader:`uniform sampler2D tDiffuse,tDepth;uniform float near,far,focus,range,maxR;uniform vec2 res;varying vec2 vUv;
  float lin(float d){float z=d*2.-1.;return 2.*near*far/(far+near-z*(far-near));}
  float coc(vec2 uv){float z=lin(texture2D(tDepth,uv).r);return clamp((z-focus)/range,0.,1.)*maxR;}
  void main(){float c=coc(vUv);vec4 base=texture2D(tDiffuse,vUv);if(c<.25){gl_FragColor=base;return;}
    vec3 s=base.rgb;float n=1.;for(int i=0;i<12;i++){float a=float(i)*2.39996;float r=sqrt(float(i)+.5)/3.5;vec2 o=vec2(cos(a),sin(a))*r*c/res;
      float cs=coc(vUv+o);if(cs>=c*.5){s+=texture2D(tDiffuse,vUv+o).rgb;n+=1.;}}
    gl_FragColor=vec4(s/n,base.a);}`};
const FxaaShader={uniforms:{tDiffuse:{value:null},res:{value:new THREE.Vector2()}},vertexShader:AtmoShader.vertexShader,
  fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 res;varying vec2 vUv;float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
  void main(){vec2 t=1./res;vec3 m=texture2D(tDiffuse,vUv).rgb;float lm=L(m),ln=L(texture2D(tDiffuse,vUv+vec2(0,t.y)).rgb),ls=L(texture2D(tDiffuse,vUv-vec2(0,t.y)).rgb),le=L(texture2D(tDiffuse,vUv+vec2(t.x,0)).rgb),lw=L(texture2D(tDiffuse,vUv-vec2(t.x,0)).rgb);
  float mn=min(lm,min(min(ln,ls),min(le,lw))),mx=max(lm,max(max(ln,ls),max(le,lw)));if(mx-mn<max(.04,mx*.12)){gl_FragColor=vec4(m,1.);return;}
  vec2 dir=vec2(-((ln)-(ls)),(le)-(lw));dir=normalize(dir+1e-5)*t;
  vec3 a=.5*(texture2D(tDiffuse,vUv+dir*-.17).rgb+texture2D(tDiffuse,vUv+dir*.17).rgb);vec3 b=a*.5+.25*(texture2D(tDiffuse,vUv-dir*.5).rgb+texture2D(tDiffuse,vUv+dir*.5).rgb);
  float lb=L(b);gl_FragColor=vec4((lb<mn||lb>mx)?a:b,1.);}`};
let post=null;
function buildPost(){
  if(post){post.dispose();post=null;}
  if(!Q.post){renderer.toneMapping=THREE.ACESFilmicToneMapping;return;}
  const w=innerWidth,h=innerHeight;
  const sceneRT=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthTexture:new THREE.DepthTexture(1,1)});
  const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType}));
  const atmo=new ShaderPass(new THREE.ShaderMaterial({...AtmoShader,uniforms:THREE.UniformsUtils.clone(AtmoShader.uniforms),defines:{RAYS:Q.rays}}),'tUnused');
  atmo.uniforms.sunDir.value=sunDir;
  composer.addPass(atmo);
  let dof=null;if(Q.dof){dof=new ShaderPass(DofShader);composer.addPass(dof);}
  let bloom=null;if(Q.bloom){bloom=new UnrealBloomPass(new THREE.Vector2(w/2,h/2),.35,.6,.92);composer.addPass(bloom);}
  composer.addPass(new OutputPass());
  let aa;if(QK==='high'){aa=new SMAAPass();composer.addPass(aa);}else{aa=new ShaderPass(FxaaShader);composer.addPass(aa);}
  post={composer,sceneRT,atmo,dof,bloom,aa,
    resize(){const pr=renderer.getPixelRatio(),W=Math.floor(innerWidth*pr),H=Math.floor(innerHeight*pr);sceneRT.setSize(W,H);composer.setPixelRatio(pr);composer.setSize(innerWidth,innerHeight);
      atmo.uniforms.res.value.set(W,H);if(dof)dof.uniforms.res.value.set(W,H);if(aa.uniforms?.res)aa.uniforms.res.value.set(W,H);},
    dispose(){sceneRT.dispose();sceneRT.depthTexture.dispose();composer.dispose();}};
  atmo.uniforms.tScene.value=sceneRT.texture;atmo.uniforms.tDepth.value=sceneRT.depthTexture;if(dof)dof.uniforms.tDepth.value=sceneRT.depthTexture;
  renderer.toneMapping=THREE.NoToneMapping;// OutputPass applies it
  post.resize();
}
// Atmosphere state shared by fog (low tier) and the post pass
const ATM={fogCol:new THREE.Color(),sunCol:new THREE.Color(),density:.01,falloff:.08,rays:.5};
const _v=new THREE.Vector3(),STATS={};window.__stats=STATS;
// scn: the forest by default, or the cabin interior, which has no fog, sky or light shafts
function renderFrame(t,scn=scene){
  const indoor=scn!==scene;skyU.time.value=t;sky.position.copy(camera.position);
  if(!post){
    if(!indoor){scene.fog=scene.fog||new THREE.FogExp2(0xffffff,.01);scene.fog.color.copy(ATM.fogCol);scene.fog.density=ATM.density*.9;}
    renderer.setRenderTarget(null);renderer.render(scn,camera);return;}
  scene.fog=null;
  renderer.setRenderTarget(post.sceneRT);renderer.render(scn,camera);STATS.calls=renderer.info.render.calls;STATS.tris=renderer.info.render.triangles;renderer.setRenderTarget(null);
  const u=post.atmo.uniforms;camera.updateMatrixWorld();
  u.projInv.value.copy(camera.projectionMatrixInverse);u.camWorld.value.copy(camera.matrixWorld);u.camPos.value.copy(camera.position);
  u.fogCol.value.copy(ATM.fogCol);u.sunCol.value.copy(ATM.sunCol);u.density.value=indoor?0:ATM.density;u.falloff.value=ATM.falloff;u.time.value=t;
  _v.copy(camera.position).addScaledVector(sunDir,500).project(camera);
  u.sunUV.value.set(_v.x*.5+.5,_v.y*.5+.5);camera.getWorldDirection(_v);u.sunFront.value=Math.max(0,_v.dot(sunDir))**2;u.rays.value=indoor?0:ATM.rays;
  if(post.dof){post.dof.uniforms.near.value=camera.near;post.dof.uniforms.far.value=camera.far;}
  post.composer.render();
}
// Dynamic resolution: keep frames under ~22 ms by trading pixel density
let ftAvg=16,ftT=0;
function dynRes(dt){ftAvg=ftAvg*.95+dt*1000*.05;ftT+=dt;if(ftT<1.5)return;ftT=0;
  if(ftAvg>24&&dynScale>.6){dynScale=Math.max(.6,dynScale-.1);applySize();}
  else if(ftAvg<14&&dynScale<1){dynScale=Math.min(1,dynScale+.05);applySize();}}
function setQuality(k){QK=k;Q=QUALITY[k];try{localStorage.setItem('forager_quality',k);}catch(e){}dynScale=1;setupShadow();buildPost();applySize();if(typeof onQualityChange==='function')onQualityChange();}
