// 주소 검사: sitemap.xml 에 실린 모든 주소를 실제로 요청해 200 으로 열리는지, 쪽마다 <title>·설명·"출처: GenRank.com" 이 있는지 확인하고
// 결과를 <저장 폴더>/url-check.json 에 남긴다. 장소·질문·달·테마마다 따로 열리는 주소가 몇 개인지 종류별로 센다.
// 사용: node demo/url_check.js <사이트 주소> <저장 폴더>   (배포 전에는 로컬 서버, 배포 뒤에는 실제 사이트)
const fs = require('fs');
const base = (process.argv[2] || 'http://localhost:8000/').replace(/\/?$/, '/');
const out = process.argv[3] || 'site/screens';
const KIND = [[/^$/, '첫 화면'], [/^weekend\.html$/, '이번 주말 판'], [/^p\//, '장소'], [/^q\//, '질문'], [/^m\//, '달'], [/^t\//, '테마'], [/^about\.html$/, '만든 방법']];

(async () => {
  const xml = await (await fetch(base + 'sitemap.xml')).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].replace(/&amp;/g, '&'));
  if (!locs.length) throw new Error('sitemap.xml 에 주소가 없음');
  // sitemap 은 배포 주소로 적혀 있다. 첫 화면 주소(가장 짧은 것)를 뿌리로 보고, 검사할 사이트 주소로 바꿔 요청한다
  const root = locs.reduce((a, b) => (b.length < a.length ? b : a)).replace(/\/?$/, '/');
  const by = {}, bad = [];
  let ok = 0, next = 0;
  const one = async (loc) => {
    const path = loc.replace(root, '').replace(/^\//, '');
    const kind = (KIND.find(([re]) => re.test(decodeURIComponent(path))) || [null, '기타'])[1];
    by[kind] = by[kind] || { urls: 0, ok_200: 0, example: decodeURIComponent(path) || '/' };
    by[kind].urls++;
    try {
      const res = await fetch(base + path, { redirect: 'manual' });
      const html = res.status === 200 ? await res.text() : '';
      const head = html.split('<main', 1)[0];
      const fine = res.status === 200 && /<title>[^<]{4,}<\/title>/.test(html) && /<meta name="description" content="[^"]{10,}"/.test(html) &&
        head.replace(/<[^>]+>/g, '').includes('출처: GenRank.com');
      if (fine) { ok++; by[kind].ok_200++; } else bad.push(decodeURIComponent(path) + ' (' + res.status + ')');
    } catch (e) { bad.push(decodeURIComponent(path) + ' (' + String(e.message || e).slice(0, 40) + ')'); }
  };
  await Promise.all(Array.from({ length: 8 }, async () => { while (next < locs.length) await one(locs[next++]); }));
  const report = { site: base, checked_at: new Date().toISOString(), sitemap_urls: locs.length, ok_200_with_title_description_source: ok,
    all_ok: ok === locs.length, by_kind: by, not_ok: bad.slice(0, 30) };
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(out + '/url-check.json', JSON.stringify(report, null, 2));
  console.log((report.all_ok ? '✓' : '✗') + ` 주소 ${locs.length}개 중 ${ok}개가 200 으로 열리고 제목·설명·출처 줄이 있음 (` +
    Object.entries(by).map(([k, v]) => `${k} ${v.ok_200}/${v.urls}`).join(', ') + ')');
  if (!report.all_ok) console.log('::warning::열리지 않는 주소가 있습니다: ' + bad.slice(0, 5).join(', '));
})().catch(e => { console.error(e); process.exit(1); });
