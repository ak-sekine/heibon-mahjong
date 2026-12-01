"""Exercise declaration bubbles through actual local and online riichi actions."""
import json
import os
import pathlib
import shutil
from playwright.sync_api import sync_playwright

BASE_URL = os.environ.get('HEIBON_URL', 'http://127.0.0.1:4173/heibon-mahjong/')
ENGINE = os.environ.get('HEIBON_BROWSER', 'chromium')
OUT = pathlib.Path(os.environ.get('HEIBON_SCREENSHOTS', '/tmp/heibon-table-ui'))
OUT.mkdir(parents=True, exist_ok=True)


with sync_playwright() as p:
    browser_type = getattr(p, ENGINE)
    launch_options = {}
    if ENGINE == 'chromium':
      launch_options['executable_path'] = os.environ.get('HEIBON_CHROMIUM') or shutil.which('chromium')
    browser = browser_type.launch(**launch_options)
    page = browser.new_page(locale='ja-JP',
      viewport={'width': 320, 'height': 568},
      device_scale_factor=2 if ENGINE == 'webkit' else 1,
      is_mobile=ENGINE == 'webkit',
      has_touch=ENGINE == 'webkit',
    )
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def expose_app(route):
        response = route.fetch()
        route.fulfill(response=response, body=response.text() + '''
window.declarationGameplayTest = { controller, render, onlineGameController };
''')

    page.route('**/src/main.ts', expose_app)
    page.goto(BASE_URL)
    page.evaluate("import('/heibon-mahjong/src/main.ts').then(app => { app.controller.random = () => .999999; app.controller.newGame(); })")
    page.wait_for_selector('#player-hand button[data-tile-id]')
    page.wait_for_function('window.declarationGameplayTest?.onlineGameController')
    page.evaluate('''async() => {
      const renderer = await import('/heibon-mahjong/src/rendering/declaration-bubbles.ts');
      const original = renderer.DeclarationBubbleRenderer.prototype.show;
      window.declarationBubbleShows = [];
      renderer.DeclarationBubbleRenderer.prototype.show = function(seat, kind, position, river, duration) {
        window.declarationBubbleShows.push({
          mode: document.body.classList.contains('online-game-active') ? 'online' : 'local',
          seat, kind, position, at: performance.now(), duration,
        });
        return original.call(this, seat, kind, position, river, duration);
      };
    }''')

    fixture = page.evaluate('''async() => {
      const [{ riichiStart }, { startMatch }] = await Promise.all([
        import('/heibon-mahjong/tests/riichi-fixture.ts'),
        import('/heibon-mahjong/src/game/match.ts'),
      ]);
      const app = window.declarationGameplayTest;
      app.controller.random = () => .999999;
      app.controller.newGame();
      app.controller.match = startMatch(riichiStart('ron'));
      app.controller.selectedTileId = null;
      app.render();
      return {
        drawnTileId: app.controller.game.players[0].drawnTile.id,
        canDeclare: app.controller.canRiichi,
      };
    }''')
    assert fixture['canDeclare'] is False, 'a tile must be selected before the real local riichi action is enabled'
    page.locator(f'#player-hand button[data-tile-id="{fixture["drawnTileId"]}"]').click()
    assert page.locator('#riichi').is_enabled(), 'the real local riichi action was not enabled for the legal fixture'
    page.evaluate('window.localActionStartedAt = performance.now()')
    page.locator('#riichi').click()
    page.locator('#local-table .declaration-bubble[data-declaration="riichi"]').wait_for(timeout=1000)
    local_metrics = page.evaluate('''() => {
      const bubble = document.querySelector('#local-table .declaration-bubble[data-declaration="riichi"]');
      const table = document.querySelector('#local-table');
      const box = bubble.getBoundingClientRect();
      const style = getComputedStyle(bubble);
      const oldPointerEvents = bubble.style.pointerEvents;
      bubble.style.pointerEvents = 'auto';
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      bubble.style.pointerEvents = oldPointerEvents;
      const show = [...window.declarationBubbleShows].reverse().find(event => event.mode === 'local');
      return {
        label: bubble.textContent, box: {left:box.left,top:box.top,right:box.right,bottom:box.bottom},
        table: table.getBoundingClientRect().toJSON(),
        display: style.display, visibility: style.visibility, opacity: Number(style.opacity),
        color: style.color, background: style.backgroundColor, fontSize: parseFloat(style.fontSize),
        width: box.width, height: box.height,
        inViewport: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
        topmost: hit === bubble || bubble.contains(hit),
        operationToShowMs: show ? show.at - window.localActionStartedAt : null,
        stateEstablished: Boolean(window.declarationGameplayTest.controller.game.players[0].riichi),
      };
    }''')
    assert local_metrics['stateEstablished'], f'local riichi state was not established: {local_metrics}'
    assert local_metrics['operationToShowMs'] is not None and 0 <= local_metrics['operationToShowMs'] < 500, local_metrics

    def assert_visible_bubble(mode, metrics, label):
        assert metrics['label'] == label, (mode, metrics)
        assert metrics['display'] != 'none' and metrics['visibility'] == 'visible' and metrics['opacity'] > 0, (mode, metrics)
        assert metrics['width'] > 0 and metrics['height'] > 0 and metrics['fontSize'] >= 21, (mode, metrics)
        assert metrics['background'] == 'rgb(255, 241, 184)' and metrics['color'] != 'rgba(0, 0, 0, 0)', (mode, metrics)
        assert metrics['inViewport'] and metrics['topmost'], (mode, metrics)

    assert_visible_bubble('local 320px', local_metrics, 'リーチ')
    page.screenshot(path=str(OUT / f'declaration-gameplay-local-320-{ENGINE}.png'))
    page.evaluate("import('/heibon-mahjong/src/i18n/index.ts').then(({setLocale}) => setLocale('en'))")
    page.wait_for_function("document.documentElement.lang === 'en'")
    assert page.locator('#local-table .declaration-bubble').inner_text() == 'Riichi', 'an active local declaration bubble did not update to English'
    page.evaluate("import('/heibon-mahjong/src/i18n/index.ts').then(({setLocale}) => setLocale('ja'))")
    page.wait_for_function("document.documentElement.lang === 'ja'")
    assert page.locator('#local-table .declaration-bubble').inner_text() == 'リーチ', 'an active local declaration bubble did not update to Japanese'
    page.wait_for_function('''() => {
      const show = window.declarationBubbleShows.find(event => event.mode === 'local');
      return show && performance.now() - show.at >= 1800 &&
        document.querySelector('#local-table .declaration-bubble');
    }''', timeout=2500)
    page.wait_for_function('''() => {
      const show = window.declarationBubbleShows.find(event => event.mode === 'local');
      return show && performance.now() - show.at >= 2100 &&
        !document.querySelector('#local-table .declaration-bubble');
    }''', timeout=1000)

    # Use the real local panel and a fixed red-five ron window, before any
    # automation can scroll the buttons into view.
    for width, height in [(320, 568), (375, 667), (390, 844)]:
      page.set_viewport_size({'width': width, 'height': height})
      page.evaluate('''() => {
        window.declarationGameplayTest.controller.newGame();
        window.scrollTo(0, 0);
      }''')
      table = page.locator('#local-table')
      before = table.bounding_box()
      scroll_before = page.evaluate('scrollY')
      page.evaluate("""async () => {
        const [{ ronGame }, { startMatch }] = await Promise.all([
          import('/heibon-mahjong/tests/ron-fixture.ts'),
          import('/heibon-mahjong/src/game/match.ts'),
        ]);
        const app = window.declarationGameplayTest;
        app.controller.match = startMatch(ronGame(1, [0], undefined, 'sou-5', true));
        app.controller.selectedTileId = null;
        app.render();
      }""")
      group = page.locator('#ron-controls')
      assert group.locator('button:visible').all_inner_texts() == ['ロン和了', '見逃す']
      assert group.locator('svg, [data-panel-part="ron-target"]').count() == 0
      assert table.bounding_box() == before
      assert page.evaluate('scrollY') == scroll_before
      assert page.evaluate('document.activeElement.id') == 'ron'
      for current_height in (height, height - 100):
        page.set_viewport_size({'width': width, 'height': current_height})
        metrics = group.evaluate("""panel => {
          const viewport = visualViewport;
          const buttons = [...panel.querySelectorAll('button')].map(button => {
            const box = button.getBoundingClientRect();
            let clipped = false;
            for (let parent = button.parentElement; parent; parent = parent.parentElement) {
              const style = getComputedStyle(parent), rect = parent.getBoundingClientRect();
              const left = rect.left + parent.clientLeft, top = rect.top + parent.clientTop;
              clipped ||= style.overflowX !== 'visible' &&
                (box.left < left - .5 || box.right > left + parent.clientWidth + .5);
              clipped ||= style.overflowY !== 'visible' &&
                (box.top < top - .5 || box.bottom > top + parent.clientHeight + .5);
            }
            return { box: box.toJSON(), clipped, enabled: !button.disabled,
              inViewport: box.left >= viewport.offsetLeft && box.top >= viewport.offsetTop &&
                box.right <= viewport.offsetLeft + viewport.width &&
                box.bottom <= viewport.offsetTop + viewport.height,
              hit: button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)) };
          });
          return { panelHeight: panel.getBoundingClientRect().height, scrollY, buttons };
        }""")
        print(f'Ron {ENGINE} {width}x{current_height}: {json.dumps(metrics)}')
        ron, skip = metrics['buttons']
        assert all(button['box']['height'] >= 44 and not button['clipped'] and button['inViewport']
                   and button['hit'] and button['enabled'] for button in (ron, skip)), metrics
        assert ron['box']['y'] == skip['box']['y'] and ron['box']['right'] < skip['box']['left'], metrics
        assert metrics['scrollY'] == scroll_before, metrics
      resized_table = table.bounding_box()
      button = page.locator('#pass-ron' if width == 375 else '#ron')
      box = button.bounding_box()
      page.mouse.click(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
      assert group.is_hidden()
      assert page.evaluate('scrollY') == scroll_before
      if width == 375:
        assert table.bounding_box() == resized_table
      else:
        assert page.evaluate("window.declarationGameplayTest.controller.game.phase") == 'won'

    page.set_viewport_size({'width': 320, 'height': 568})
    online = page.evaluate('''async() => {
      const [fixture, matchModule, engine, views] = await Promise.all([
        import('/heibon-mahjong/tests/riichi-fixture.ts'),
        import('/heibon-mahjong/src/game/match.ts'),
        import('/heibon-mahjong/src/online/game-engine.ts'),
        import('/heibon-mahjong/src/online/game-view.ts'),
      ]);
      const app = window.declarationGameplayTest;
      const connected = new Set([0]);
      const identities = [0,1,2,3].map(seat => ({
        seat, name: seat === 0 ? 'テスト人間' : `CPU${seat}`,
        control: seat === 0 ? 'human' : 'cpu', connected: seat === 0,
      }));
      const source = fixture.riichiStart('ron');
      const players = source.players.map((player, seat) => ({
        ...player, control: identities[seat].control,
      }));
      let session = {
        schemaVersion: 1, gameRevision: 1,
        match: matchModule.startMatch({...source, players}), status: 'playing',
        identities, hostSeat: 0, decision: null, declarations: [],
      };
      const onlineView = () => views.createPlayerGameView(session, 0, 'ABC234', connected);
      app.onlineGameController.receive({type:'game-started', view:onlineView()});
      app.onlineGameController.setActionSender((action, expectedGameRevision, requestId) => {
        session = engine.applyOnlineGameAction(session, 0, {
          ...action, requestId, expectedGameRevision,
        }, connected, Date.now());
        window.declarationGameplaySession = session;
        app.onlineGameController.receive({type:'game-action-result', requestId, ok:true, gameRevision:session.gameRevision});
        app.onlineGameController.receive({type:'game-state', view:onlineView()});
        return true;
      });
      window.declarationGameplaySession = session;
      const tileId = onlineView().self.riichiTileIds[0];
      return {tileId, canDeclare: Boolean(tileId)};
    }''')
    assert online['canDeclare'], 'the actual online game engine exposed no legal riichi action for the test fixture'
    page.locator(f'#online-player-hand button[data-tile-id="{online["tileId"]}"]').click()
    assert page.locator('#online-riichi').is_enabled(), 'the real online riichi action was not enabled for the legal fixture'
    page.evaluate('window.onlineActionStartedAt = performance.now()')
    page.locator('#online-riichi').click()
    page.locator('#online-table .declaration-bubble[data-declaration="riichi"]').wait_for(timeout=1000)
    online_metrics = page.evaluate('''() => {
      const bubble = document.querySelector('#online-table .declaration-bubble[data-declaration="riichi"]');
      const table = document.querySelector('#online-table');
      const box = bubble.getBoundingClientRect();
      const style = getComputedStyle(bubble);
      const oldPointerEvents = bubble.style.pointerEvents;
      bubble.style.pointerEvents = 'auto';
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      bubble.style.pointerEvents = oldPointerEvents;
      const show = [...window.declarationBubbleShows].reverse().find(event => event.mode === 'online');
      return {
        label: bubble.textContent, box: {left:box.left,top:box.top,right:box.right,bottom:box.bottom},
        table: table.getBoundingClientRect().toJSON(),
        display: style.display, visibility: style.visibility, opacity: Number(style.opacity),
        color: style.color, background: style.backgroundColor, fontSize: parseFloat(style.fontSize),
        width: box.width, height: box.height,
        inViewport: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
        topmost: hit === bubble || bubble.contains(hit),
        operationToShowMs: show ? show.at - window.onlineActionStartedAt : null,
        stateEstablished: window.declarationGameplaySession.declarations.some(event => event.kind === 'riichi'),
      };
    }''')
    assert online_metrics['stateEstablished'], f'online engine did not publish its resolved riichi state: {online_metrics}'
    assert online_metrics['operationToShowMs'] is not None and 0 <= online_metrics['operationToShowMs'] < 500, online_metrics
    assert_visible_bubble('online 320px', online_metrics, 'リーチ')
    page.screenshot(path=str(OUT / f'declaration-gameplay-online-320-{ENGINE}.png'))
    page.wait_for_function('''() => {
      const show = [...window.declarationBubbleShows].reverse().find(event => event.mode === 'online');
      return show && performance.now() - show.at >= 1800 &&
        document.querySelector('#online-table .declaration-bubble');
    }''', timeout=2500)
    page.wait_for_function('''() => {
      const show = [...window.declarationBubbleShows].reverse().find(event => event.mode === 'online');
      return show && performance.now() - show.at >= 2100 &&
        !document.querySelector('#online-table .declaration-bubble');
    }''', timeout=1000)
    assert not errors, f'page errors: {errors}'
    print('Local and online riichi UI actions produced visible 320px bubbles and each expired after two seconds.')
    print(f'local evidence: {json.dumps(local_metrics, ensure_ascii=False)}')
    print(f'online evidence: {json.dumps(online_metrics, ensure_ascii=False)}')
    browser.close()
