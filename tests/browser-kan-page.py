import os
"""Real public-page controls; no routed source or synthetic win results."""
import shutil, pathlib
out=pathlib.Path(os.environ.get('HEIBON_SCREENSHOTS', 'docs/verification/step13.5.2/screenshots')) / 'browser-kan-page';out.mkdir(parents=True,exist_ok=True)
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    for width, height in [(320,568),(375,547),(390,844),(430,844),(1280,800)]:
        page = browser.new_page(locale='ja-JP', viewport={'width':width,'height':height}, has_touch=True)
        errors=[]
        page.on('pageerror', lambda e: errors.append(str(e)))
        # Expose the controller used by the page module itself. Importing
        # /heibon-mahjong/src/main.ts separately creates another Vite module
        # instance (the page imports main.ts with a transformed URL query).
        def expose_page_controller(route):
            response=route.fetch()
            route.fulfill(response=response,body=response.text()+"\nwindow.testController = controller;\n")
        page.route('**/src/verification/page.ts',expose_page_controller)
        page.goto(os.environ.get('HEIBON_BASE_URL', 'http://127.0.0.1:4173/heibon-mahjong/') + 'kan-test.html')
        page.wait_for_selector('#scenario-help:not(:empty)')
        # Read this page's state for assertions only. Every action uses the UI.
        page.evaluate("window.readGame=()=>window.testController.game")
        def check():
            snapshot=page.evaluate('''()=>{
              const g=readGame(),m=window.testController.match;
              const ts=[...g.liveWall,...g.deadWall,...g.players.flatMap(p=>[...p.hand,...p.river,...p.melds.flatMap(x=>x.tiles),...(p.drawnTile?[p.drawnTile]:[])])];
              const html=document.querySelector('main').innerHTML, hidden=[],revealed=new Set();
              const winnerIds=g.winResult?.winMethod==='ron'?g.winResult.winners.map(w=>w.winnerId):g.winResult?[g.winResult.winnerId]:[];
              for(const id of winnerIds) {
                const p=g.players[id];for(const t of [...p.hand,...(p.drawnTile?[p.drawnTile]:[])]) revealed.add(t.id);
                if(p.riichi) for(let i=0;i<=g.kanCount;i++) revealed.add(g.deadWall[5+2*i].id);
              }
              for(const p of g.players.slice(1)) if(!winnerIds.includes(p.id)) hidden.push(...p.hand,...(p.drawnTile?[p.drawnTile]:[]));
              for(const t of g.liveWall) hidden.push(t);
              for(let i=0;i<g.deadWall.length;i++) {
                const exposed=i>=4 && i%2===0 && i<=4+2*g.kanCount;
                if(!exposed && !revealed.has(g.deadWall[i].id)) hidden.push(g.deadWall[i]);
              }
              const leaks=[];
              for(const tile of hidden) {
                const id=tile.id;
                for(const e of document.querySelectorAll('*')) for(const a of e.attributes)
                  if(a.value.includes(id)) leaks.push({id,tag:e.tagName,attribute:a.name,value:a.value});
                const w=document.createTreeWalker(document.querySelector('main'),NodeFilter.SHOW_TEXT);
                while(w.nextNode()) if(w.currentNode.nodeValue.includes(id)) leaks.push({id,text:w.currentNode.nodeValue});
              }
              return {game:g,html,leaks,integrity:ts.length===136&&new Set(ts.map(t=>t.id)).size===136,
                points:m.points.reduce((a,b)=>a+b,0)+m.depositSticks*1000,
                noOverflow:document.documentElement.scrollWidth<=innerWidth};
            }''')
            assert snapshot['noOverflow']
            assert snapshot['integrity']
            assert snapshot['points']==100000
            assert not snapshot['leaks'],snapshot['leaks']
        def load(mode):
            page.select_option('#scenario',mode)
            page.locator('#load-scenario').tap()
            check()
        for mode in ['ankan','daiminkan','kakan','rinshan']:
            load(mode)
            if mode=='daiminkan':
                page.locator('#call-kan').tap()
            else:
                page.locator('#kan').tap()
                assert page.locator('#candidate-controls').is_hidden()
            page.wait_for_function('!testController.progressing')
            assert page.locator('.dora-slot[data-tile-id]').count()==2
            check()
            page.locator('#tsumo').tap()
            assert '嶺上開花 1翻' in page.locator('#win-result').inner_text()
            check()
            page.locator('#view-table').tap()
        load('chankan')
        page.locator('#start-cpu-kan').tap()
        check()
        assert page.locator('#ron-controls svg, #ron-target').count()==0
        assert page.locator('.pending-kan-tile svg').count()==1
        group=page.locator('.open-meld[data-kan-pending]')
        assert group.get_attribute('data-meld-type')=='pon'
        assert group.locator('svg').count()==4
        assert page.locator('.pending-kan-tile').get_attribute('data-tile-id') is None
        assert page.locator('#ron').evaluate('e=>e===document.activeElement')
        page.wait_for_timeout(100)
        for sel in ['#ron','#pass-ron']:
            r=page.locator(sel).bounding_box()
            assert r['y']>=0 and r['y']+r['height']<=height
        page.screenshot(path=str(out/f'{width}-pending.png'),full_page=True)
        page.locator('#ron').tap()
        assert page.locator('.pending-kan-tile').count()==0
        assert page.evaluate("readGame().players[1].melds[0].type")=='pon'
        assert '槍槓 1翻' in page.locator('#win-result').inner_text()
        page.locator('#view-table').tap()
        load('chankan')
        page.locator('#start-cpu-kan').tap()
        page.evaluate("""()=>{window.nativeViewport=visualViewport;window.testViewport=new EventTarget();Object.assign(testViewport,{height:300,offsetTop:24});Object.defineProperty(window,'visualViewport',{configurable:true,get:()=>testViewport});nativeViewport.dispatchEvent(new Event('resize'));}""")
        page.wait_for_function("""()=>[...document.querySelectorAll('#ron,#pass-ron')].every(e=>{let r=e.getBoundingClientRect();return r.top>=24&&r.bottom<=324})""")
        page.screenshot(path=str(out/f'{width}-viewport.png'),full_page=True)
        page.locator('#pass-ron').tap()
        assert page.locator('.pending-kan-tile').count()==0
        assert page.locator('#ron-controls').is_hidden()
        page.evaluate("Object.defineProperty(window,'visualViewport',{configurable:true,get:()=>nativeViewport})")
        page.screenshot(path=str(out/f'{width}-passed.png'),full_page=True)
        assert page.evaluate("readGame().players[1].melds[0].type")=='kakan'
        check()
        load('chankan')
        assert page.locator('.pending-kan-tile').count()==0
        page.locator('#start-cpu-kan').tap()
        page.locator('#load-scenario').tap()
        assert page.locator('.pending-kan-tile').count()==0
        assert page.locator('#ron-controls').is_hidden()
        page.locator('#start-cpu-kan').tap()
        page.locator('#new-game').tap()
        page.locator('#confirm-new-game').tap()
        assert page.locator('.pending-kan-tile').count()==0
        assert page.locator('#ron-controls').is_hidden()
        check()
        load('multiple')
        for i in range(2):
            page.locator('#kan').tap()
            if i == 0:
                assert page.locator('#candidate-options button').count() == 2
                page.locator('#candidate-options button').first.tap()
            else:
                assert page.locator('#candidate-controls').is_hidden()
            page.wait_for_function('!testController.progressing')
            check()
        assert page.locator('.dora-slot[data-tile-id]').count()==3
        tile=page.evaluate('readGame().players[0].drawnTile.id')
        page.locator(f'#player-hand button[data-tile-id="{tile}"]').tap()
        page.locator('#discard').tap()
        assert page.evaluate('readGame().players[0].drawnTile') is None
        load('opening')
        page.set_viewport_size({'width':width,'height':max(380,height-120)})
        page.locator('#kan').tap()
        page.locator('#candidate-back').tap()
        check()
        page.locator('.kan-lab a').tap()
        page.wait_for_url('**/heibon-mahjong/')
        assert page.locator('#scenario').count()==0
        assert not errors,errors
        print(f'{width}x{height}: public page passed',flush=True)
        page.close()
    browser.close()
