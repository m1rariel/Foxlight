import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {project,releaseLinks} from './github.mjs';

const exec = promisify(execFile);
const cli = process.env.ORCA_CLI_COMMAND;
const inOrca = process.env.ORCA_AGENT_SESSION_ID || process.env.ORCA_TERMINAL_HANDLE;
const url = new URL('index.html', import.meta.url).href;

// Optional integration test: node --test site/panorama.test.mjs inside Orca.
test('Панорама, движение и документы сайта', {
  skip: !cli || !inOrca ? 'Нужны ORCA_CLI_COMMAND и сессия Orca' : false,
  timeout: 240_000,
}, async t => {
  async function orca(...args) {
    const {stdout} = await exec(cli, [...args, '--json'], {
      timeout: 25_000, maxBuffer: 2 * 1024 * 1024,
    });
    const reply = JSON.parse(stdout);
    assert.equal(reply.ok, true, JSON.stringify(reply.error));
    return reply.result;
  }

  const {browserPageId: page} = await orca('tab', 'create', '--headless', '--url', url);
  assert(page, 'Orca должна вернуть ID собственной вкладки');
  try {
    const run = (...args) => orca(...args, '--page', page);
    const evaluate = async expression => {
      const {result} = await run('eval', '--expression', expression);
      return typeof result === 'string' ? JSON.parse(result) : result;
    };
    const state = () => evaluate(`(() => {
      const dialog = document.querySelector('#panorama-view');
      const artwork = document.querySelector('.scenes');
      const image = artwork.querySelector('img.active');
      const rect = element => {
        const {x,y,width,height} = element.getBoundingClientRect();
        return {x,y,width,height};
      };
      return {
        open: dialog.open, modal: dialog.matches(':modal'),
        width: innerWidth, height: innerHeight, scroll: scrollY,
        dialog: rect(dialog), artwork: rect(artwork), image: rect(image),
        imageReady: image.complete && image.naturalWidth > 0,
        cover: getComputedStyle(image).objectFit,
        scene: image.getAttribute('src'), text: dialog.innerText.trim(),
        interfaceHidden: ['header','#world','footer'].every(selector =>
          getComputedStyle(document.querySelector(selector)).visibility === 'hidden'),
        overlay: getComputedStyle(artwork,'::after').content,
        artworkInDialog: artwork.parentElement === dialog,
        artworkInHero: artwork.parentElement.matches('.hero'),
        focusReturned: document.activeElement === document.querySelector('.hero .panorama'),
        corners: [[1,1],[innerWidth-2,1],[1,innerHeight-2],[innerWidth-2,innerHeight-2]]
          .every(([x,y]) => dialog.contains(document.elementFromPoint(x,y)))
      };
    })()`);
    async function click(selector) {
      const point = await evaluate(`(() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        const r = element.getBoundingClientRect();
        return {x:r.x+r.width/2,y:r.y+r.height/2,
          visible:r.width>0 && r.height>0 && r.x>=0 && r.y>=0 &&
            r.right<=innerWidth && r.bottom<=innerHeight,
          target:element.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
      })()`);
      assert(point.visible && point.target, `Кнопка доступна для клика: ${selector}`);
      await run('mouse', 'click', '--x', String(point.x), '--y', String(point.y));
    }
    function fullscreen(s) {
      assert(s.open && s.modal && s.artworkInDialog, 'Открыт модальный просмотр с панорамой');
      assert.equal(s.text, '', 'В просмотре нет текста');
      assert(s.interfaceHidden, 'Не видно текста шапки, следующего раздела и подвала');
      assert.equal(s.overlay, 'none', 'В открытой панораме нет затемнения под текст');
      assert(s.corners, 'Диалог перекрывает четыре угла окна');
      for (const [name, r] of [['диалог', s.dialog], ['панорама', s.artwork], ['изображение', s.image]]) {
        assert(Math.abs(r.x) <= 1 && Math.abs(r.y) <= 1 &&
          Math.abs(r.width-s.width) <= 1 && Math.abs(r.height-s.height) <= 1,
        `${name} занимает всё окно: ${JSON.stringify(r)}, ${s.width}×${s.height}`);
      }
      assert(s.imageReady, 'Изображение панорамы загружено');
      assert.equal(s.cover, 'cover');
    }

    await t.test('Четыре кнопки загрузки и все выпуски доступны на телефоне и компьютере',async()=>{
      const downloads=releaseLinks();
      for (const width of [320,1366]) {
        await run('viewport','--width',String(width),'--height','720',...(width===320?['--mobile']:[]));
        await run('goto','--url',url);
        await run('wait','--selector','header .download[data-platform="windows"]');
        // Capture trusted clicks without opening GitHub or downloading the archives.
        const result=await evaluate(`(() => {
          window.releaseClicks=[];
          document.addEventListener('click',e=>{
            const a=e.target.closest('a[href*="/releases"]');
            if (!a) return;
            e.preventDefault();
            releaseClicks.push([e.isTrusted,a.href,a.relList.contains('noreferrer')]);
          },true);
          const pairs=[...document.querySelectorAll('header .download')].map(a=>{
            const r=a.getBoundingClientRect();
            const target=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
            return [a.dataset.platform,a.innerText.trim().split(/\\s+/).at(-1),
              r.width>0 && r.height>=44 && r.left>=0 && r.right<=innerWidth && a.contains(target),
              a.getAttribute('aria-label').includes('ZIP')];
          });
          return [pairs,document.body.scrollWidth-innerWidth];
        })()`);
        assert.deepEqual(result,[[['macos','macOS',true,true],['windows','Windows',true,true]],0]);
        const expected=[];
        for(const section of ['header','footer']) for(const [platform,href] of Object.entries(downloads)) {
          await run('click','--selector',section+' a[data-platform="'+platform+'"]');
          expected.push([true,href,true]);
        }
        await run('click','--selector','footer a[href$="/releases"]');
        expected.push([true,project+'/releases',true]);
        assert.deepEqual(await evaluate('window.releaseClicks'),expected);
      }
    });

    for (const [width, height, scroll] of [[927,819,570], [1366,550,0], [390,844,0]]) {
      await t.test(`${width}×${height}, прокрутка ${scroll}`, async () => {
        await run('viewport', '--width', String(width), '--height', String(height),
          ...(width === 390 ? ['--mobile'] : []));
        await run('goto', '--url', url);
        await run('wait', '--load', 'load');
        await run('wait', '--selector', '#party button');
        if (scroll) await evaluate(`window.scrollTo({top:${scroll},behavior:'instant'}), scrollY`);
        const before = await state();
        assert.equal(before.width, width);
        assert.equal(before.height, height);
        assert.equal(before.scroll, scroll, 'Открываем с заданной позиции страницы');
        await click('.hero .panorama');
        await run('wait', '--selector', 'dialog#panorama-view[open]');
        fullscreen(await state());

        await click('#panorama-view [data-icon="next"]');
        const next = await state();
        assert.notEqual(next.scene, before.scene, 'Кнопка меняет кадр');
        fullscreen(next);
        await click('#panorama-view [data-icon="prev"]');
        assert.equal((await state()).scene, before.scene, 'Предыдущий кадр возвращается');
        if (width === 390) {
          const swipes = await evaluate(`(() => {
            const target = document.querySelector('#panorama-view');
            const touch = (x,y) => new Touch({identifier:1,target,clientX:x,clientY:y});
            return [[-85,10],[70,220],[85,0],[22,3]].map(([dx,dy]) => {
              target.dispatchEvent(new TouchEvent('touchstart',{touches:[touch(190,200)]}));
              target.dispatchEvent(new TouchEvent('touchend',{changedTouches:[touch(190+dx,200+dy)]}));
              return target.querySelector('img.active').getAttribute('src');
            });
          })()`);
          assert.deepEqual(swipes, [next.scene,next.scene,before.scene,before.scene],
            'Только длинные горизонтальные жесты меняют панораму');
        }

        await click('#panorama-view .panorama');
        let closed = await state();
        assert(!closed.open && closed.artworkInHero && closed.focusReturned,
          'Выход кнопкой возвращает панораму и фокус');
        assert(Math.abs(closed.scroll-before.scroll) <= 1,
          `Выход кнопкой сохраняет прокрутку: ${before.scroll} → ${closed.scroll}`);

        await click('.hero .panorama');
        fullscreen(await state());
        await run('keypress', '--key', 'ArrowRight');
        assert.notEqual((await state()).scene, before.scene, 'Стрелка меняет кадр');
        await run('keypress', '--key', 'Escape');
        closed = await state();
        assert(!closed.open && closed.artworkInHero && closed.focusReturned,
          'Escape возвращает панораму и фокус');
        assert(Math.abs(closed.scroll-before.scroll) <= 1,
          `Escape сохраняет прокрутку: ${before.scroll} → ${closed.scroll}`);
        assert.equal(closed.scene, next.scene, 'Выбранный кадр сохраняется после выхода');
      });
    }

    await run('viewport', '--width', '927', '--height', '819');
    await run('set', 'media', '--reduced-motion', 'no-preference');
    await run('goto', '--url', url);
    await run('wait', '--selector', '#party button');
    await t.test('Открытие во время плавной прокрутки останавливает страницу', async () => {
      const start = await evaluate(`(async () => {
        window.scrollTo({top:0,behavior:'instant'});
        await new Promise(requestAnimationFrame);
        window.scrollTo({top:810,behavior:'smooth'});
        let frames=0;
        while(scrollY<100 && frames++<120) await new Promise(requestAnimationFrame);
        const pos=scrollY;
        document.querySelector('.hero .panorama').click();
        return pos;
      })()`);
      assert(start > 0 && start < 720, 'Кнопка нажата в процессе прокрутки');
      await run('wait', '--timeout', '800');
      const opened = await state();
      fullscreen(opened);
      assert(Math.abs(opened.scroll-start) <= 1, 'Прокрутка остановилась под диалогом');
      await run('keypress', '--key', 'Escape');
      const closed = await state();
      assert(closed.focusReturned && Math.abs(closed.scroll-start) <= 1);
    });

    await run('set', 'media', '--reduced-motion', 'reduce');
    await t.test('Системное уменьшение движения отключает эффекты в панораме', async () => {
      await run('wait', '--selector', '.motion-switch:disabled');
      await click('.hero .panorama');
      await click('#panorama-view [data-icon="next"]');
      fullscreen(await state());
      assert.deepEqual(await evaluate(`[
        document.querySelector('.motion-switch').getAttribute('aria-pressed'),
        getComputedStyle(document.documentElement).scrollBehavior,
        document.getAnimations().length
      ]`), ['false', 'auto', 0]);
      await run('keypress', '--key', 'Escape');
    });

    await t.test('Повторная ссылка из подвала открывает начало каждого документа', async () => {
      for (const id of ['terms','privacy','credits']) {
        const selector = 'footer a[href="#'+id+'"]';
        await run('click', '--selector', selector);
        await run('wait', '--selector', '#'+id+'.info-nav');
        await evaluate('window.scrollTo({top:document.body.scrollHeight,behavior:"instant"}),scrollY');
        await click(selector);
        await run('wait', '--fn', 'document.querySelector(".info h2").getBoundingClientRect().top >= 0');
        assert(await evaluate('document.querySelector(".info h2").getBoundingClientRect().bottom < innerHeight'));
      }
    });

    await t.test('Ссылки на обработку данных открывают нужный раздел и работают после перезагрузки', async () => {
      await run('viewport','--width','320','--height','568','--mobile');
      await run('goto','--url',url+'#privacy/choice');
      await run('wait','--selector','.info-toc [aria-current="location"]');
      const sectionState = () => evaluate(`(() => {
        const el = document.getElementById(location.hash.slice(1));
        const heading = el.querySelector('h3').getBoundingClientRect();
        return [location.hash, document.querySelector('.info-toc [aria-current]')?.hash,
          heading.top>=0 && heading.bottom<=innerHeight, document.body.scrollWidth<=innerWidth,
          document.querySelectorAll('.info input, .info form').length];
      })()`);
      for(const section of ['choice','statistics','crashes']){
        const hash='#privacy/'+section;
        if(section!=='choice')await run('click','--selector','.info-toc a[href="'+hash+'"]');
        await run('wait','--selector','.info-toc a[aria-current][href="'+hash+'"]');
        assert.deepEqual(await sectionState(),[hash,hash,true,true,0]);
      }
      await run('reload');
      await run('wait','--selector','.info-toc a[aria-current][href="#privacy/crashes"]');
      assert.deepEqual(await sectionState(),['#privacy/crashes','#privacy/crashes',true,true,0]);
      await run('click','--selector','.info-toc a[href="#privacy/browser"]');
      await run('click','--selector','#clear-settings');
      await run('wait','--selector','#cancel-clear:not([hidden])');
      await run('click','--selector','.info-toc a[href="#privacy/choice"]');
      assert(await evaluate('document.querySelector("#cancel-clear").hidden'),
        'Незавершённое удаление отменяется при уходе в другой раздел');
      await run('viewport','--width','1920','--height','1200');
      await run('set','media','--reduced-motion','no-preference');
      await run('goto','--url',url+'#credits/components');
      await run('reload');
      await run('wait','--selector','.info-toc a[aria-current][href="#credits/components"]');
      assert.deepEqual(await sectionState(),['#credits/components','#credits/components',true,true,0],
        'Внизу высокой страницы оглавление учитывает прямую ссылку');
      await run('click','--selector','.info details:first-of-type summary');
      await run('click','--selector','.info-toc a[href="#credits/fonts"]');
      await run('wait','--selector','.info-toc a[aria-current][href="#credits/fonts"]');
      assert(await evaluate('document.querySelector(".info details").open'),
        'Раскрытая лицензия остаётся открытой после перехода по оглавлению');
    });
  } finally {
    await orca('tab', 'close', '--page', page);
  }
});
