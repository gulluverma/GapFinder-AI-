import {readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
async function check(path){for(const e of await readdir(path,{withFileTypes:true})){let f=join(path,e.name);if(e.isDirectory())await check(f);else if(/\.(m?js)$/.test(f)){const r=spawnSync(process.execPath,['--check',f],{stdio:'inherit'});if(r.status!==0)process.exit(r.status||1);console.log('Syntax valid:',f)}}}
for(const dir of ['app','lib','worker','scripts'])await check(dir);
