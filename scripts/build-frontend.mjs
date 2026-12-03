import {readFile,mkdir,copyFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';import {assets} from '../frontend-assets.mjs';
const root=new URL('../public/',import.meta.url),out=new URL('../dist/',import.meta.url);await mkdir(out,{recursive:true});
for(const [file,type] of Object.values(assets)){
 const source=new URL(file,root),body=await readFile(source,'utf8');
 if(type==='text/javascript'){execFileSync(process.execPath,['--check',fileURLToPath(source)],{stdio:'inherit'});for(const match of body.matchAll(/from\s+['"]\.\/([^'"]+)['"]/g))if(!assets['/'+match[1]])throw new Error(file+' imports an unserved module '+match[1]);}
 await copyFile(source,new URL(file,out));
}
console.log('Validated and built '+Object.keys(assets).length+' frontend assets in dist/.');
