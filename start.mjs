// Local portfolio preview. Each product also runs independently with npm start.
import { spawn } from 'node:child_process';
const children = [];
function stop(code) {
  for (const child of children) child.kill('SIGTERM');
  process.exitCode = code;
}
for(const [i,dir] of ['portfolio','cartwise','reclaim','be-ready'].entries()){
  const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('./'+dir+'/',import.meta.url),stdio:'inherit',env:{PORT:String(4180+i)}});
  children.push(child);
  child.once('error',()=>stop(1));
  child.once('exit',code=>{ if (code) stop(code); });
}
process.once('SIGINT',()=>stop(0));
process.once('SIGTERM',()=>stop(0));
