import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const electron = process.env.FOXLIGHT_ELECTRON || 'work/windows/Electron.app/Contents/MacOS/Electron';
const dir = mkdtempSync(join(tmpdir(),'fox-test-'));
try {
  for (const phase of ['new','resume'])
    execFileSync(electron,['windows/check.cjs',dir,phase],{timeout:30000,stdio:'inherit'});
} finally { rmSync(dir,{recursive:true,force:true}); }
