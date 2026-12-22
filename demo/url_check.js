// 주소 검사: sitemap.xml 에 실린 모든 주소를 실제로 요청해 200 으로 열리는지, 쪽마다 <title>·설명·공유 그림(og:image)·"출처: GenRank.com" 이 있는지
// 확인하고 결과를 <저장 폴더>/url-check.json 에 남긴다.
//  - 장소·질문·달·테마마다 따로 열리는 주소가 몇 개인지 종류별로 세고, 종류마다 실제 주소 하나와 그 쪽의 제목·설명·공유 그림 주소를 적는다 (by_kind)
//  - 제목·설명·공유 그림이 쪽마다 다른지: 서로 다른 값이 몇 개인지 센다 (distinct)
//  - 공유 그림 주소를 하나씩 요청해 그림 파일이 200 으로 열리는지 센다 (og_images)
//  - 서버가 요청이 너무 많다고(429) 하거나 잠깐 못 받으면(503) 기다렸다가 다시 묻는다. 다시 물은 횟수도 적는다 (retried_after_429)
// 사용: node demo/url_check.js <사이트 주소> <저장 폴더>   (배포 전에는 로컬 서버, 배포 뒤에는 실제 사이트)
const fs = require('fs');
const base = (process.argv[2] || 'http://localhost:8000/').replace(/\/?$/, '/');
const out = process.argv[3] || 'site/screens';
const KIND = [[/^$/, '첫 화면'], [/^weekend\.html$/, '이번 주말 판'], [/^p\//, '장소'], [/^q\//, '질문'], [/^m\//, '달'], [/^t\//, '테마'],
  [/^said\.html$/, '근거(AI 답 문장 전부)'], [/^about\.html$/, '만든 방법']];
const unesc = s => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// 429·503 이면 Retry-After(없으면 5, 10, 20, 40, 60초)만큼 기다렸다가 다시 묻는다. 여섯 번째 답은 그대로 돌려준다
let retried = 0;
const WAIT = [5, 10, 20, 40, 60];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function ask(url, opt) {
  for (let i = 0; ; i++) {
    const res = await fetch(url, opt);
    if ((res.status !== 429 && res.status !== 503) || i >= WAIT.length) return res;
    const after = Number(res.headers.get('retry-after'));
    retried++;
    await sleep(1000 * Math.min(60, after > 0 ? after : WAIT[i]));
  }
}

(async () => {
  const xml = await (await ask(base + 'sitemap.xml')).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].replace(/&amp;/g, '&'));
  if (!locs.length) throw new Error('sitemap.xml 에 주소가 없음');
  // sitemap 은 배포 주소로 적혀 있다. 첫 화면 주소(가장 짧은 것)를 뿌리로 보고, 검사할 사이트 주소로 바꿔 요청한다
  const root = locs.reduce((a, b) => (b.length < a.length ? b : a)).replace(/\/?$/, '/');
  const by = {}, bad = [], titles = new Set(), descs = new Set(), ogs = new Map();
  let ok = 0, next = 0;
  const one = async (loc) => {
    const path = loc.replace(root, '').replace(/^\//, '');
    const kind = (KIND.find(([re]) => re.test(decodeURIComponent(path))) || [null, '기타'])[1];
    by[kind] = by[kind] || { urls: 0, ok_200: 0, example: null };
    by[kind].urls++;
    try {
      const res = await ask(base + path, { redirect: 'manual' });
      const html = res.status === 200 ? await res.text() : '';
      const head = html.split('<main', 1)[0];
      const title = (html.match(/<title>([^<]{4,})<\/title>/) || [])[1];
      const desc = (html.match(/<meta name="description" content="([^"]{10,})"/) || [])[1];
      const og = (html.match(/<meta property="og:image" content="([^"]+)"/) || [])[1];
      const fine = res.status === 200 && title && desc && og && head.replace(/<[^>]+>/g, '').includes('출처: GenRank.com');
      if (fine) {
        ok++; by[kind].ok_200++;
        titles.add(title); descs.add(desc);
        if (!ogs.has(og)) ogs.set(og, loc);
        // 종류마다 보기 하나: 주소가 가장 짧은 쪽(읽기 쉬운 이름)
        if (!by[kind].example || decodeURIComponent(loc).length < by[kind].example.url.length)
          by[kind].example = { url: decodeURIComponent(loc), title: unesc(title), description: unesc(desc), og_image: decodeURIComponent(og) };
      } else bad.push(decodeURIComponent(path) + ' (' + res.status + (title ? '' : ', 제목 없음') + (desc ? '' : ', 설명 없음') + (og ? '' : ', 공유 그림 없음') + ')');
    } catch (e) { bad.push(decodeURIComponent(path) + ' (' + String(e.message || e).slice(0, 40) + ')'); }
  };
  await Promise.all(Array.from({ length: 8 }, async () => { while (next < locs.length) await one(locs[next++]); }));
  // 공유 그림: 쪽마다 적힌 그림 주소를 하나씩 요청해 그림 파일로 열리는지 본다 (본문은 받지 않는다)
  const imgs = [...ogs.keys()], badImg = [];
  let imgOk = 0, at = 0;
  const img = async (u) => {
    try {
      const res = await ask(base + u.replace(root, '').replace(/^\//, ''), { method: 'HEAD', redirect: 'manual' });
      if (res.status === 200 && /^image\//.test(res.headers.get('content-type') || '')) imgOk++;
      else badImg.push(decodeURIComponent(u) + ' (' + res.status + ')');
    } catch (e) { badImg.push(decodeURIComponent(u) + ' (' + String(e.message || e).slice(0, 40) + ')'); }
  };
  await Promise.all(Array.from({ length: 4 }, async () => { while (at < imgs.length) await img(imgs[at++]); }));
  const report = { site: base, checked_at: new Date().toISOString(), sitemap_urls: locs.length, ok_200_with_title_description_og_image_source: ok,
    distinct: { pages: ok, titles: titles.size, descriptions: descs.size, og_images: ogs.size },
    og_images: { requested: imgs.length, ok_200_image: imgOk, not_ok: badImg.slice(0, 30) }, retried_after_429: retried,
    all_ok: ok === locs.length && titles.size === ok && descs.size === ok && ogs.size === ok && imgOk === imgs.length, by_kind: by, not_ok: bad.slice(0, 30) };
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(out + '/url-check.json', JSON.stringify(report, null, 2));
  console.log((report.all_ok ? '✓' : '✗') + ` 주소 ${locs.length}개 중 ${ok}개가 200 으로 열리고 제목·설명·공유 그림·출처 줄이 있음 (` +
    Object.entries(by).map(([k, v]) => `${k} ${v.ok_200}/${v.urls}`).join(', ') + ')');
  console.log(`  서로 다른 제목 ${titles.size}개, 설명 ${descs.size}개, 공유 그림 ${ogs.size}개 · 공유 그림 파일 ${imgOk}/${imgs.length}개가 200`);
  if (!report.all_ok) console.log('::warning::열리지 않는 주소나 겹치는 제목·설명·공유 그림이 있습니다: ' + bad.concat(badImg).slice(0, 5).join(', '));
})().catch(e => { console.error(e); process.exit(1); });
