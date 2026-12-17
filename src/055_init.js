// ---- Boot: load assets, then build the world ----
await loadAll();
document.getElementById('loadtxt').textContent='Growing the forest…';
await new Promise(r=>setTimeout(r,30));
buildPost();applySize();
buildTerrain();buildForest();buildProps();buildCabin();buildGrid();buildWeather();
document.getElementById('loading').classList.add('hidden');
