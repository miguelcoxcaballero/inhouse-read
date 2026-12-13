// Run against two compiled checkouts. This measures the production WASM
// converters in Node and verifies the exact serialized checkpoints.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const roots = process.argv.slice(2);
const counts = (process.env.IHR_ROOM_COUNTS || '1,36,160,1000').split(',').map(Number);
const repeats = Number(process.env.IHR_ROOM_REPEATS || 5);
if (roots.length !== 2 || !Number.isInteger(repeats) || repeats < 1 || counts.some(count => !Number.isInteger(count) || count < 1)) {
  throw Error('Expected two compiled checkout paths and positive counts and repetitions');
}
const cores = await Promise.all(roots.map(async root => {
  const path = resolve(root,'src/wasm/ui/inhouse_read_ui.js');
  const core = await import(pathToFileURL(path).href);
  core.initSync({module:await readFile(path.replace(/\.js$/,'_bg.wasm'))});
  return core;
}));
function fixture(count) {
  const local = Array.from({length:count},(_,index) => ({id:`local-${index}`,driveFileId:`drive-${index}`}));
  const remote = local.map(({driveFileId}) => ({id:`imported-${driveFileId}`,driveFileId}));
  const rows = [...local].reverse().map(({id},index) => [
    `book:${id}`,0,[.15+index/100_000,-.2,0,1000],[.02,.2,.15],[.019,.581,-.299,-.011],.2,-.24,-.5,null
  ]);
  return {input:JSON.stringify([2,[1,1000],rows]),local,remote};
}
function measure(core,{input,local,remote}) {
  const begin = performance.now();
  const checkpoint = core.room_physics_for_cloud(input,local);
  const encoded = performance.now();
  const restored = core.room_physics_for_device(checkpoint,remote);
  return {checkpoint,restored,encodeMs:encoded-begin,decodeMs:performance.now()-encoded};
}
for (const count of counts) {
  const room = fixture(count);
  const reference = measure(cores[0],room);
  const verify = ({checkpoint,restored}) => {
    if (checkpoint !== reference.checkpoint || restored !== reference.restored) throw Error(`Checkpoint changed with ${count} books`);
  };
  verify(measure(cores[1],room));
  const sha256 = createHash('sha256').update(reference.checkpoint).digest('hex');
  for (let round = 0; round < repeats; round++) {
    for (const index of round % 2 ? [1,0] : [0,1]) {
      const sample = measure(cores[index],room);
      verify(sample);
      console.log(JSON.stringify({checkout:roots[index],count,round,sha256,encodeMs:sample.encodeMs,decodeMs:sample.decodeMs}));
    }
  }
}
