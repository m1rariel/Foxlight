// Explicit release-time check. The website itself never fetches GitHub metadata.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

export const project='https://github.com/m1rariel/Foxlight';
export const currentTag='fox2-2026-12-30';
const archives={macos:'Foxlight-macOS.zip',windows:'Foxlight-Windows-x64.zip'};

export function releaseLinks(tag=currentTag) {
  assert.match(tag,/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/);
  return Object.fromEntries(Object.entries(archives).map(([platform,name])=>
    [platform,project+'/releases/download/'+tag+'/'+name]));
}

export function latestDownloads(list) {
  // Don't silently pair an older Mac build with a newer Windows build.
  const release=list.filter(r=>!r.draft && Date.parse(r.published_at) &&
    r.assets?.some(a=>Object.values(archives).includes(a.name)))
    .sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at))[0];
  assert(release,'Нет опубликованных архивов Foxlight');
  const links=releaseLinks(release.tag_name);
  for (const [platform,name] of Object.entries(archives)) {
    const asset=release.assets.find(a=>a.name===name);
    assert(asset?.state==='uploaded' && asset.size>0,'В выпуске '+release.tag_name+' недоступен '+name);
    assert.equal(asset.browser_download_url,links[platform]);
  }
  return links;
}

export function checkLinks(html,links=releaseLinks()) {
  for (const section of ['header','footer']) {
    const part=html.split('<'+section+'>')[1]?.split('</'+section+'>')[0];
    assert(part,section);
    const anchors=Array.from(part.matchAll(/<a\b[^>]*\bhref="[^"]+\.zip"[^>]*>/g),m=>m[0]);
    assert.equal(anchors.length,2,'Нужны обе платформы в '+section);
    for (const [platform,url] of Object.entries(links)) {
      const anchor=anchors.find(a=>a.includes('data-platform="'+platform+'"'));
      assert(anchor?.includes('href="'+url+'"'),section+' · '+platform+' · '+url);
      assert.match(anchor,/\brel="[^"]*\bnoreferrer\b/);
      assert.doesNotMatch(anchor,/\sdownload(?:=|[\s>])/);
    }
  }
  assert.equal([...html.matchAll(/href="[^"]+\.zip"/g)].length,4);
  assert(html.includes('href="'+project+'/releases"'));
  assert(!/(?:\.\.\/outputs\/|href="downloads\/)/.test(html));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const response=await fetch('https://api.github.com/repos/m1rariel/Foxlight/releases?per_page=100',
    {signal:AbortSignal.timeout(20000),headers:{Accept:'application/vnd.github+json'}});
  if (!response.ok) throw Error('GitHub Releases HTTP '+response.status);
  const links=latestDownloads(await response.json());
  for(const [platform,url] of Object.entries(links)) console.log(platform,url);
  assert.deepEqual(links,releaseLinks(),'Обновите currentTag и обе пары ссылок в index.html');
  checkLinks(readFileSync(new URL('index.html',import.meta.url),'utf8'),links);
}
