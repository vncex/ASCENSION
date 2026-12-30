"""Acceptance tests in a real browser engine (Playwright Chromium, iPhone-sized touch viewport, simulated clock).
Run: python3 -m http.server 8123   then   python3 tests/e2e.py [history.json] [webkit]"""
import sys, json, time
from playwright.sync_api import sync_playwright
URL='http://localhost:8123/'; HIST=sys.argv[1] if len(sys.argv)>1 else None
GL=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
res=[]; errs=[]
def ok(n,c,x=''): res.append(bool(c)); print('PASS' if c else 'FAIL',n,x if not c else '')
Q="document.querySelector('%s')"
with sync_playwright() as p:
    b=p.chromium.launch(args=GL)
    def ctx(t,**k):
        c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=1,has_touch=True,is_mobile=True,timezone_id=k.get('tz','Asia/Tokyo'),accept_downloads=True)
        g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.on('console',lambda m:m.type=='error' and 'ERR_INTERNET' not in m.text and errs.append(m.text)); g.clock.install(time=t); g.goto(URL); return c,g
    def start(g): g.wait_for_selector('#start'); g.click('[data-s="1"]'); g.wait_for_function("document.querySelector('#sheet').dataset.snap==='half'",timeout=30000); g.wait_for_timeout(500)
    def full(g):
        for _ in range(3):
            if g.evaluate("document.querySelector('#sheet').dataset.snap")!='full': g.evaluate("document.querySelector('#grab').click()"); g.wait_for_timeout(500)
    def check(g,s,n):
        for i in range(n): g.evaluate("(s)=>{const b=[...document.querySelectorAll(`.sec[data-k=${s}] [data-a=check]`)].find(x=>x.getAttribute('aria-checked')==='false');b.click()}",s)
    pts=lambda g:g.evaluate("[...document.querySelectorAll('.cells i.on')].length"); txt=lambda g,s:g.inner_text(s)
    page=lambda g,v:(g.evaluate("document.querySelector('#menu button').click()"),g.wait_for_timeout(300),g.click(f'#nav [data-v={v}]'),g.wait_for_timeout(500))
    shut=lambda g:g.evaluate("document.querySelectorAll('dialog').forEach(d=>d.close())")

    c,g=ctx('2026-03-07T22:00:00-05:00'); start(g); full(g)   # the evening before the spring DST change; device set to Tokyo time
    ok('Charlotte date and time shown on a device in another time zone','Saturday, March 7' in txt(g,'.when') and '10:0' in txt(g,'.when'),txt(g,'.when'))
    check(g,'morning',1); ok('1  checking updates progress immediately',pts(g)==1 and '1 of 12' in txt(g,'#list .meter'))
    g.evaluate("document.querySelector('#list [aria-checked=true]').click()"); ok('2  unchecking reverses it',pts(g)==0 and '0 of 12' in txt(g,'#list .meter'))
    check(g,'morning',4); check(g,'afternoon',3); check(g,'night',2); ok('4  uneven completion does not win',pts(g)==8 and '1 task to win' in txt(g,'.status'))
    check(g,'night',1); g.wait_for_timeout(300); ok('3  three in every section wins, with victory scene',g.query_selector('#victory') and 'Day won' in txt(g,'.status'))
    ok('    streak shows as provisional','Provisional until midnight' in txt(g,'.hand')); g.evaluate("document.querySelector('#victory').click()")
    g.wait_for_timeout(600); g.reload(); g.wait_for_selector('#peek .cells'); g.wait_for_timeout(900); ok('5  reload preserves data (IndexedDB)',pts(g)==9)
    g.clock.set_system_time('2026-03-08T00:00:03-05:00'); g.wait_for_timeout(2500); ok('6  Charlotte midnight opens a new checklist',pts(g)==0 and 'Sunday, March 8' in txt(g,'.when') and 'Day secured' in txt(g,'dialog'),txt(g,'.when')); shut(g)
    ok('17 23-hour day counts down correctly','22h 59m' in txt(g,'#left') or '23h 00m' in txt(g,'#left'),txt(g,'#left'))
    ok('10 unfinished today keeps the streak',txt(g,'.hand .n')=='1')
    page(g,'progress'); g.evaluate("document.querySelector('#progress [data-a=day][data-id=\"2026-03-07\"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))"); ok('7  finished day is saved and read-only','10/12' in txt(g,'dialog') and 'read-only' in txt(g,'dialog') and not g.query_selector('dialog [data-a=check]')); shut(g); page(g,'home')
    g.clock.set_system_time('2026-03-11T09:00:00-04:00'); g.wait_for_timeout(2500); ok('9  missed days break the streak and are recorded',txt(g,'.hand .n')=='0' and '3 days closed' in txt(g,'dialog'),txt(g,'dialog')); shut(g)
    # swipes with real touch input
    cd=c.new_cdp_session(g); 
    def swipe(y0,y1,x=195,n=10):
        cd.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y0}]})
        for i in range(1,n+1): cd.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x,'y':y0+(y1-y0)*i/n}]}); g.wait_for_timeout(16)
        cd.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); g.wait_for_timeout(700)
    sn=lambda:g.evaluate("document.querySelector('#sheet').dataset.snap"); g.evaluate("(()=>{const s=document.querySelector('#sheet');while(s.dataset.snap!=='collapsed')document.querySelector('#grab').click()})()"); g.wait_for_timeout(500)
    a=sn(); swipe(560,380); d1=sn(); swipe(400,90); d2=sn(); swipe(650,300); sc=g.evaluate("document.querySelector('#list').scrollTop"); d3=sn(); ok('15 swipe expands in steps; full list scrolls normally',[a,d1,d2,d3]==['collapsed','half','full','full'] and sc>100,[a,d1,d2,d3,sc])
    g.evaluate("document.querySelector('#list').scrollTop=0"); swipe(300,790); ok('15 swipe down closes from the top of the list',sn()!='full',sn())
    # new recurring task through the form
    full(g); g.click('.sec[data-k=night] .add'); g.click('[data-new]'); g.fill('#t-name','<b>Lift & log</b>'); g.select_option('#t-type','weekdays'); g.click('dialog .btn.go'); g.wait_for_timeout(300)
    ok('8  new repeating task is on today, text shown literally','<b>Lift & log</b>' in txt(g,'.sec[data-k=night]')); page(g,'library'); g.fill('#plandate','2026-03-14'); g.wait_for_timeout(200); sat='Lift' in g.inner_text('#library .card:nth-of-type(3)'); g.fill('#plandate','2026-03-16'); g.wait_for_timeout(200); ok('8  weekday task skips Saturday, returns Monday',not sat and 'Lift' in g.inner_text('#library .card:nth-of-type(3)'))
    # goals
    page(g,'goals'); g.click('text=Save $1,000'); g.wait_for_timeout(300); g.click('#goals .goal'); g.fill('#gp','400'); g.click('dialog [data-f=prog] .btn'); g.wait_for_timeout(300); ok('12 ring follows progress','40%' in txt(g,'#gv .dial'))
    g.fill('#gp','1000'); g.click('dialog [data-f=prog] .btn'); g.wait_for_timeout(500); ok('12 reaching the target completes the ring and announces it','Goal accomplished' in ''.join(x.inner_text() for x in g.query_selector_all('dialog'))); g.click('[data-p]'); shut(g); g.wait_for_timeout(500); g.reload(); g.wait_for_selector('.orbit .badge',timeout=20000); ok('13 pinned accomplishment persists','Save $1,000' in txt(g,'.orbit'))
    # quality off
    page(g,'settings'); g.click('[data-a=quality][data-v=off]'); g.wait_for_timeout(400); page(g,'home'); full(g); before=pts(g); check(g,'morning',1); ok('19 works with 3D off',pts(g)==before+1 and g.evaluate("document.documentElement.classList.contains('flat')"))
    page(g,'settings'); g.click('[data-a=quality][data-v=medium]'); g.wait_for_timeout(1500); ok('19 3D comes back on',not g.evaluate("document.documentElement.classList.contains('flat')"))
    # backup and restore
    with g.expect_download() as dl: g.click('[data-a=backup]')
    f='/tmp/asc-backup.json'; dl.value.save_as(f); g.wait_for_timeout(400); page(g,'home'); full(g); n=pts(g); check(g,'afternoon',2); page(g,'settings'); g.set_input_files('#file',f); g.click('dialog [data-i="0"]'); g.wait_for_timeout(900); page(g,'home'); ok('18 restore returns the exact backed-up state',pts(g)==n and len(json.load(open(f))['data']['days'])==4)
    page(g,'settings'); g.set_input_files('#file',{'name':'x.json','mimeType':'application/json','buffer':b'{"nope":1}'}); g.wait_for_timeout(300); ok('18 a wrong file is refused',"isn't an ASCENSION backup" in txt(g,'#toasts'))
    with g.expect_download() as dl: g.click('[data-a=csv][data-v=daily]')
    dl.value.save_as('/tmp/d.csv'); ok('18 CSV export has one row per day',len(open('/tmp/d.csv').read().strip().split('\n'))==6)
    with g.expect_download() as dl: g.click('[data-a=ics]')
    dl.value.save_as('/tmp/r.ics'); ok('   calendar reminder file is well formed',open('/tmp/r.ics').read().count('BEGIN:VEVENT')==4)
    # offline
    g.evaluate("navigator.serviceWorker.ready.then(()=>1)"); g.wait_for_timeout(1500); c.set_offline(True); page(g,'home'); g.reload(); g.wait_for_selector('#peek .cells',timeout=20000); g.wait_for_timeout(700); full(g); n=pts(g); check(g,'night',1); g.wait_for_timeout(400); g.reload(); g.wait_for_selector('#peek .cells'); g.wait_for_timeout(700); ok('14 full app loads, saves and reloads offline',pts(g)==n+1); c.set_offline(False)
    # erase
    page(g,'settings'); g.evaluate("document.querySelector('[data-a=erase]').click()"); g.fill('#er','ERASE'); g.click('#erb'); start(g); full(g); ok('   erase, then start over the same day: fresh 12-task list',txt(g,'.dial small')=='0/12',txt(g,'.dial small')); c.close()
    # screens: labels, sizes, overflow
    c,g=ctx('2026-12-30T12:10:00-05:00',tz='America/New_York'); start(g); page(g,'settings')
    if HIST: g.set_input_files('#file',HIST); g.click('dialog [data-i="0"]'); g.wait_for_timeout(1500); shut(g)
    for w in (320,390,768):
        g.set_viewport_size({'width':w,'height':780})
        for v in ('home','progress','goals','library','settings'):
            page(g,v); r=g.evaluate("""()=>{const pg=[...document.querySelectorAll('.page')].find(e=>!e.hidden);const vis=e=>{const r=e.getBoundingClientRect();return r.width&&r.height};
              const small=[...pg.querySelectorAll('button')].filter(e=>vis(e)&&!e.closest('table')&&(e.offsetHeight<44||e.offsetWidth<40)).map(e=>e.outerHTML.slice(0,90));const noname=[...document.querySelectorAll('button,input:not([type=file]),select')].filter(e=>vis(e)&&e.getAttribute('aria-hidden')!=='true'&&!(e.getAttribute('aria-label')||e.textContent?.trim()||e.labels?.[0]?.innerText)).map(e=>e.outerHTML.slice(0,90));
              return {wide:pg.scrollWidth-pg.clientWidth,small,noname}}"""); 
            if r['wide']>0 or r['small'] or r['noname']: ok(f'layout {v} at {w}px',False,r)
    ok('16/20 every screen at 320, 390 and 768 px: no sideways scroll, 44 px targets, named controls',all(res)); g.set_viewport_size({'width':390,'height':844})
    if HIST:
        H=json.load(open(HIST))['data']; page(g,'progress'); g.click('[data-a=range][data-v=all]'); g.click('[data-a=unit][data-v=day]'); g.wait_for_timeout(500); done=sum(1 for o in H['occurrences'] if o['done'] and not o['skipped']); n=g.evaluate("+document.querySelector('[data-chart]').dataset.n"); shown=int(g.inner_text('#progress .nums b').replace(',','')); ok('11 chart and totals match an independent count of the file',n==len(H['days'])+1 and shown==done,[n,len(H['days']),shown,done])
        g.close()
    ok('no script errors',not errs,errs[:4]); b.close()
print(f'{sum(res)}/{len(res)} passed'); sys.exit(0 if all(res) else 1)
