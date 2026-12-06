// FEDViz — bootstrap.js
bindDialogBackdrop($('metricDefinitionsDialog'));
bind('runValidation',showValidation);
bind('saveSession',saveVizSession);
bind('loadSession',()=>$('vizInput').click());
$('vizInput').onchange=async e=>{const f=e.target.files[0];e.target.value='';await loadVizSession(f)};

$('uploadAbsoluteTime').onchange=()=>{savePreferences();uploadPelletPreview()};
restorePreferences();
function updateBetaToggle(){ $('betaTesting').setAttribute('aria-pressed',String(betaTestingEnabled));$('betaTesting').textContent=betaTestingEnabled?'Beta features: on':'Beta features';}
updateBetaToggle();
bind('betaTesting',()=>{betaTestingEnabled=!betaTestingEnabled;try{localStorage.setItem('fedviz-beta-features',String(betaTestingEnabled))}catch(e){}updateBetaToggle();render()});
bind('resetSettings',resetPreferences);
// Save analysis preferences separately from the last-dataset cache.
for(const event of ['change','input','click'])document.addEventListener(event,e=>{
 if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement){if(e.target.type!=='file')queueMicrotask(savePreferences)}
});
window.addEventListener('pagehide',savePreferences);
render();

