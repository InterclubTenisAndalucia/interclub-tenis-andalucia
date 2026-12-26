const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
let html=read('interclub-preview.html');
html=html.replace(/<link rel="stylesheet" href="interclub-mejoras\/preview.css">/,()=>'<style>'+read('interclub-mejoras/preview.css')+'</style>');
for(const file of ['supabase-config.js','interclub-mejoras/model.js','interclub-mejoras/preview.js']){
 const pattern='<script src="'+file+'"></script>';
 const code=read(file).replace(/<\/script/gi,'<\\/script');
 html=html.replace(pattern,()=>'<script>'+code+'</script>');
}
html=html.replace('<head>','<head><script>window.INTERCLUB_DEMO_START=true;</script>');
fs.writeFileSync(path.join(root,'interclub-vista-previa.html'),html);
if(process.argv[2])fs.writeFileSync(process.argv[2],html);
