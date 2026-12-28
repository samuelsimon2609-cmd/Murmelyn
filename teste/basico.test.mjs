import {abrir} from './ambiente.mjs'; import assert from 'assert';
const {w,CA,erros,faltam}=await abrir(); assert(CA.pronto); await CA.db.por('kv',{id:'a',v:1}); assert.equal((await CA.db.get('kv','a')).v,1); CA.chaves.set('x','sk-1234'); assert.equal(CA.chaves.mascara('x'),'•••• 1234');
console.log('ok; faltam',faltam.length,'erros',erros);process.exit(0)
