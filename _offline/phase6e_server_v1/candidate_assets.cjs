'use strict';
// Exact read-only mounts of already frozen, synthetic browser models.
// No directory exposure, generated catalog or copied/modified frozen source.
const path=require('node:path'),root=path.resolve(__dirname,'../..');
const paths=Object.freeze({
 '/training-coach-catalog.js':'coach-review-demo/catalog.js',
 '/training-intake-data.js':'independent-intake-demo/data.js',
 '/training-rules-catalog.js':'training-rules-demo/catalog.js',
 '/training-rules-model.js':'training-rules-demo/model.js'
});
function mount(assets){for(const [url,file]of Object.entries(paths)){if(assets.has(url))throw Error('duplicate_candidate_asset');assets.set(url,path.join(root,file));}return assets;}
module.exports={mount,paths};
