import json
import os
import pathlib
import shutil
from playwright.sync_api import sync_playwright
from browser_decision_layout import assert_decisions_match, decision_metrics

out = pathlib.Path(os.environ.get('HEIBON_SCREENSHOTS', '/tmp/heibon-table-ui')) / 'browser-action-panel'
out.mkdir(parents=True, exist_ok=True)
reports = []

with sync_playwright() as p:
    browser_name = os.environ.get('HEIBON_BROWSER', 'chromium')
    browser_type = getattr(p, browser_name)
    launch = {}
    if browser_name == 'chromium':
        launch = {'executable_path': os.environ.get('HEIBON_CHROMIUM') or shutil.which('chromium'), 'args': ['--no-sandbox']}
    browser = browser_type.launch(**launch)
    for width in [320, 375, 390, 430]:
        page = browser.new_page(locale='ja-JP', viewport={'width': width, 'height': 844})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto('http://127.0.0.1:4173/heibon-mahjong/')
        def assert_common_colors(selector):
            colors = page.locator(selector).evaluate_all('''buttons => buttons.map(button => {
              const style = getComputedStyle(button), disabled = button.disabled && button.getAttribute('aria-busy') !== 'true';
              return { background: style.backgroundColor, color: style.color,
                expectedBackground: disabled ? 'rgb(157, 162, 124)' : 'rgb(248, 220, 145)',
                expectedColor: disabled ? 'rgb(32, 53, 44)' : 'rgb(21, 78, 60)' };
            })''')
            assert all(color['background'] == color['expectedBackground'] and color['color'] == color['expectedColor']
                       for color in colors), (width, selector, colors)
        page.evaluate("""async () => {
          const { ActionPanel } = await import('/heibon-mahjong/src/ui/action-panel.ts');
          const { createOnlineActionPanelState } = await import('/heibon-mahjong/src/online/action-panel-state.ts');
          const { TILE_KINDS, ordinaryTile, redFive } = await import('/heibon-mahjong/src/model/tile.ts');
          const template = document.querySelector('#game-controls-template');
          const host = document.createElement('div');
          host.style.width = '100%';
          host.style.maxWidth = '430px';
          host.style.margin = '12px auto';
          host.dataset.browserActionPanel = 'true';
          document.body.append(host);
          const clone = (mode, events) => {
            const root = template.content.firstElementChild.cloneNode(true);
            root.setAttribute('aria-label', `${mode} acceptance panel`);
            host.append(root);
            return new ActionPanel(root, event => events.push(event));
          };
          const localEvents = [];
          const onlineEvents = [];
          const localPanel = clone('local', localEvents);
          const onlinePanel = clone('online', onlineEvents);
          const tile = { id: 'own-physical-tile', tile: ordinaryTile(TILE_KINDS.find(t => t.category === 'suited' && t.suit === 'sou' && t.rank === 5)) };
          const view = {
            viewerSeat: 0, status: 'playing', turnPlayerId: 0, phase: 'awaiting-discard', result: null,
            seats: [
              { seat: 0, name: 'You', control: 'human', connected: true, riichi: false, drawnTile: tile },
              { seat: 1, name: 'CPU1', control: 'cpu', connected: true, riichi: false, drawnTile: null },
              { seat: 2, name: 'CPU2', control: 'cpu', connected: true, riichi: false, drawnTile: null },
              { seat: 3, name: 'CPU3', control: 'cpu', connected: true, riichi: false, drawnTile: null },
            ],
            self: {
              seat: 0, isHost: true, discardableTileIds: [tile.id], riichiTileIds: [], canTsumo: false,
              canKyuushuKyuuhai: false, kanOptions: [], callOptions: [], canRon: false, ronTile: null, decision: null,
            },
          };
          const privateMarker = 'opponent-private-physical-id';
          const secondFive = { id: 'own-physical-tile-2', tile: ordinaryTile(tile.tile) };
          const redFiveTile = { id: 'own-red-physical-tile', tile: redFive('sou') };
          const calledFive = { id: 'called-physical-tile', tile: ordinaryTile(tile.tile) };
          view.seats[1].hand = [{ id: privateMarker, tile: tile.tile }];
          const update = (selected = null, pending = false, decisionPending = false, kanOpen = false, seconds = null) => {
            const state = createOnlineActionPanelState(view, selected, pending, decisionPending, kanOpen, seconds);
            localPanel.update(state);
            onlinePanel.update(state);
            return state;
          };
          window.actionPanelBrowser = { host, localEvents, onlineEvents, localPanel, onlinePanel, view, tile, update, privateMarker,
            secondFive, redFiveTile, calledFive };
        }""")

        page.evaluate("""() => {
          const test = window.actionPanelBrowser;
          const state = test.update();
          const localRoot = test.host.children[0];
          const onlineRoot = test.host.children[1];
          window.actionPanelBrowser.initial = {
            state,
            localDiscardDisabled: localRoot.querySelector('[data-panel-part="discard"]').disabled,
            localRiichiHidden: localRoot.querySelector('[data-panel-part="riichi"]').hidden,
            onlineDiscardDisabled: onlineRoot.querySelector('[data-panel-part="discard"]').disabled,
          };
        }""")
        # Own-turn discard is visible and disabled before a tile is selected.
        assert page.evaluate("""() => {
          const initial = window.actionPanelBrowser.initial;
          return initial.state.buttons.discard.visible && !initial.state.buttons.discard.enabled &&
            !initial.state.buttons.riichi.visible && initial.localDiscardDisabled && initial.localRiichiHidden && initial.onlineDiscardDisabled;
        }""")
        assert page.evaluate("""() => {
          const test = window.actionPanelBrowser;
          const signature = root => [...root.querySelectorAll('[data-panel-part]')].map(node => [
            node.dataset.panelPart, node.hidden, node.disabled ?? false, node.textContent,
          ]);
          return JSON.stringify(signature(test.host.children[0])) === JSON.stringify(signature(test.host.children[1]));
        }""")
        assert page.evaluate("""() => !window.actionPanelBrowser.host.innerHTML.includes(window.actionPanelBrowser.privateMarker)""")
        assert page.locator('[data-browser-action-panel] [data-panel-part="discard"]').count() == 2
        assert page.locator('[data-browser-action-panel] [data-panel-part="discard"]').nth(0).is_disabled()
        assert page.locator('[data-browser-action-panel] [data-panel-part="riichi"]').nth(0).is_hidden()
        assert page.locator('[data-browser-action-panel] [data-panel-part="tsumo"]').nth(0).is_hidden()
        assert_common_colors('[data-browser-action-panel] button.ui-button:not(.tile-choice)')

        page.evaluate("""() => {
          const test = window.actionPanelBrowser;
          test.view.self.riichiTileIds = [test.tile.id];
          test.update(test.tile.id);
        }""")
        assert page.locator('[data-browser-action-panel] [data-panel-part="discard"]').nth(1).is_enabled()
        assert page.locator('[data-browser-action-panel] [data-panel-part="riichi"]').nth(1).is_visible()
        assert page.locator('[data-browser-action-panel] [data-panel-part="riichi"]').nth(1).is_enabled()
        page.locator('[data-browser-action-panel] [data-panel-part="discard"]').nth(0).focus()
        assert page.evaluate("document.activeElement === document.querySelector('[data-browser-action-panel]').children[0].querySelector('[data-panel-part=discard]')")
        page.keyboard.press('Enter')
        assert page.evaluate("window.actionPanelBrowser.localEvents") == [{'type': 'discard'}]

        page.evaluate("""() => {
          const test = window.actionPanelBrowser;
          test.host.children[1].querySelector('[data-panel-part="riichi"]').click();
          test.view.self.canTsumo = true;
          test.update(test.tile.id, true);
        }""")
        assert page.evaluate("window.actionPanelBrowser.localEvents") == [{'type': 'discard'}]
        assert page.evaluate("window.actionPanelBrowser.onlineEvents") == [{'type': 'riichi'}]
        assert page.locator('[data-browser-action-panel] [data-panel-part="discard"]').nth(0).is_disabled()
        assert page.locator('[data-browser-action-panel] [data-panel-part="tsumo"]').nth(1).is_visible()

        page.evaluate("""() => {
          const test = window.actionPanelBrowser;
          test.view.self.canTsumo = false;
          test.view.self.decision = null;
          test.view.turnPlayerId = 0;
          test.view.phase = 'awaiting-discard';
          test.view.self.kanOptions = [
            { id: 'server-kan-option', type: 'ankan', tiles: [test.tile] },
            { id: 'server-kan-other', type: 'kakan', tiles: [test.secondFive] },
          ];
          test.update(test.tile.id, false, false, true);
        }""")
        assert page.locator('[data-browser-action-panel] [data-panel-part="candidate-controls"]').nth(1).is_visible()
        assert page.locator('[data-browser-action-panel] [data-panel-part="normal-controls"]').nth(1).is_hidden()
        assert_common_colors('[data-browser-action-panel] [data-panel-part="candidate-options"] button.ui-button')
        online_panel = page.locator('[data-browser-action-panel] > [data-panel-part="root"]').nth(1)
        events_before_kan_back = page.evaluate("window.actionPanelBrowser.onlineEvents.length")
        online_panel.locator('[data-panel-part="candidate-back"]').click()
        assert page.evaluate("before => window.actionPanelBrowser.onlineEvents.slice(before)", events_before_kan_back) == [
          {'type': 'cancel-kan'}
        ], 'kan Back may only update local candidate UI state, never declare a kan'
        assert online_panel.locator('[data-panel-part="candidate-controls"]').is_hidden()
        assert online_panel.locator('[data-panel-part="normal-controls"]').is_visible(), 'kan Back did not restore ordinary controls'
        page.evaluate("window.actionPanelBrowser.update(null, false, false, true)")
        assert online_panel.locator('[data-panel-part="candidate-controls"]').is_visible()
        online_panel.locator('[data-panel-part="candidate-options"] button').first.click()
        online_events = page.evaluate("window.actionPanelBrowser.onlineEvents")
        assert online_events[-1] == {'type': 'select-kan', 'optionId': 'server-kan-option'}, online_events

        page.evaluate("""() => {
          const test = window.actionPanelBrowser;
          test.view.self.kanOptions = [{ id: 'server-kan-option', type: 'ankan', tiles: [test.tile] }];
          test.view.self.callOptions = [{ id: 'server-call-option', type: 'pon', tiles: [test.tile], calledTileId: 'called', handTileIds: ['own-physical-tile'] }];
          test.view.self.decision = { windowId: 'call-1', type: 'call', expiresAt: Date.now() + 10000, expectedGameRevision: 1, answered: false };
          test.view.turnPlayerId = 3;
          test.view.phase = 'awaiting-call';
          test.update(null, false, false, false, 10);
        }""")
        assert page.locator('[data-browser-action-panel] [data-panel-part="call-controls"]').nth(1).is_visible()
        assert page.locator('[data-browser-action-panel] [data-panel-part="pass-call"]').nth(1).is_enabled()
        assert_common_colors('[data-browser-action-panel] [data-panel-part="call-pon"].ui-button')
        call_panel_metrics = page.evaluate("""() => {
          const root = document.querySelector('[data-browser-action-panel]').children[1];
          const status = root.querySelector('[data-panel-part="call-status"]');
          const actionStatus = root.querySelector('[data-panel-part="action-status"]');
          const choices = [...root.querySelectorAll('[data-panel-part="call-controls"] .decision-buttons button:not([hidden])')]
            .filter(button => button.dataset.panelPart !== 'candidate-back' && button.dataset.panelPart !== 'pass-call');
          const pass = root.querySelector('[data-panel-part="pass-call"]');
          const box = element => element.getBoundingClientRect();
          const text = root.innerText;
          const statusBox = box(status), choiceBox = choices[0] ? box(choices[0]) : null, passBox = box(pass);
          return { passed: choices.length === 1 && status.innerText === '鳴き判断の残り 10 秒です。' &&
            actionStatus.innerText === '鳴き判断を待っています。' &&
            (text.match(/鳴き判断の残り/gu) || []).length === 1 &&
            statusBox.bottom <= choiceBox?.top && Math.abs(choiceBox?.top - passBox.top) < 1 &&
            statusBox.bottom <= passBox.top,
            choiceCount: choices.length, statusText: status.innerText, actionStatusText: actionStatus.innerText, text,
            statusBox: statusBox.toJSON(), choiceBox: choiceBox?.toJSON() ?? null, passBox: passBox.toJSON(),
            groupDisplay: getComputedStyle(root.querySelector('[data-panel-part="call-controls"] .decision-buttons')).display,
            groupColumns: getComputedStyle(root.querySelector('[data-panel-part="call-controls"] .decision-buttons')).gridTemplateColumns,
          };
        }""")
        assert call_panel_metrics['passed'], (width, call_panel_metrics)
        pon_geometry = decision_metrics(online_panel.locator('[data-panel-part="call-controls"]'))
        if width == 375:
            online_panel.screenshot(path=str(out / '375-online-pon.png'))
        for seconds in [9, 8]:
          page.evaluate("seconds => window.actionPanelBrowser.update(null, false, false, false, seconds)", seconds)
          assert page.evaluate("""() => {
            const root = document.querySelector('[data-browser-action-panel]').children[1];
            return (root.innerText.match(/鳴き判断の残り/gu) || []).length === 1 &&
              !root.querySelector('[data-panel-part="action-status"]').innerText.includes('残り');
          }""")
        for call_type, label in [('chi', 'チー'), ('pon', 'ポン'), ('daiminkan', 'カン')]:
          page.evaluate("""({callType}) => {
            const test = window.actionPanelBrowser;
            test.view.self.callOptions[0].type = callType;
            test.update(null, false, false, false, 10);
          }""", {'callType': call_type})
          assert page.evaluate("""label => {
            const root = document.querySelector('[data-browser-action-panel]').children[1];
            const part = label === 'チー' ? 'call-chi' : label === 'ポン' ? 'call-pon' : 'call-kan';
            return root.querySelector(`[data-panel-part="${part}"]`).innerText === label &&
              (root.innerText.match(/鳴き判断の残り/gu) || []).length === 1;
          }""", label)
        page.evaluate("""() => {
          const test = window.actionPanelBrowser;
          test.view.self.callOptions[0].type = 'pon';
          test.update(null, false, false, false, 10);
        }""")
        page.evaluate("""() => {
          const test = window.actionPanelBrowser;
          test.view.self.callOptions = [
            { id: 'server-call-option-a', type: 'pon', tiles: [test.tile, test.redFiveTile, test.calledFive], calledTileId: test.calledFive.id, handTileIds: [test.tile.id, test.redFiveTile.id] },
            { id: 'server-call-option-b', type: 'pon', tiles: [test.tile, test.secondFive, test.calledFive], calledTileId: test.calledFive.id, handTileIds: [test.tile.id, test.secondFive.id] },
          ];
          test.update(null, false, false, false, 10);
        }""")
        events_before_back = page.evaluate("window.actionPanelBrowser.onlineEvents.length")
        online_panel.locator('[data-panel-part="call-pon"]').click()
        assert page.locator('[data-browser-action-panel] [data-panel-part="pass-call"]').nth(1).is_hidden()
        assert online_panel.locator('[data-panel-part="candidate-options"] button[data-action-choice="call"]').count() == 2
        assert online_panel.locator('[data-panel-part="candidate-back"]').inner_text() == '戻る'
        assert online_panel.locator('[data-panel-part="normal-controls"]').is_hidden()
        online_panel.locator('[data-panel-part="candidate-back"]').click()
        assert online_panel.locator('[data-panel-part="candidate-options"] button').count() == 0
        assert page.evaluate("window.actionPanelBrowser.onlineEvents.length") == events_before_back, 'Back must not send a call action'
        assert online_panel.locator('[data-panel-part="call-pon"]').is_visible()
        online_panel.locator('[data-panel-part="call-pon"]').click()
        online_panel.locator('[data-panel-part="candidate-options"] button[data-action-choice="call"]').last.click()
        online_events = page.evaluate("window.actionPanelBrowser.onlineEvents")
        assert online_events[-1] == {'type': 'select-call', 'optionId': 'server-call-option-b'}, online_events
        page.evaluate("""() => {
          const test = window.actionPanelBrowser;
          test.view.self.decision = null;
          test.view.self.callOptions = [];
          test.view.turnPlayerId = 0;
          test.view.phase = 'awaiting-discard';
          test.update();
        }""")
        assert page.evaluate("""() => {
          const root = document.querySelector('[data-browser-action-panel]').children[1];
          return root.querySelector('[data-panel-part="call-controls"]').hidden &&
            !root.innerText.includes('鳴き判断の残り');
        }""")

        page.evaluate("""() => {
          const test = window.actionPanelBrowser;
          test.view.self.callOptions = [{ id: 'passable-call', type: 'chi', tiles: [test.tile], calledTileId: 'called', handTileIds: ['own-physical-tile'] }];
          test.view.self.decision = { windowId: 'call-2', type: 'call', expiresAt: Date.now() + 10000, expectedGameRevision: 2, answered: false };
          test.view.turnPlayerId = 3;
          test.view.phase = 'awaiting-call';
          test.update(null, false, false, false, 10);
        }""")
        online_panel.locator('[data-panel-part="pass-call"]').click()
        online_events = page.evaluate("window.actionPanelBrowser.onlineEvents")
        assert online_events[-1] == {'type': 'pass-call'}, online_events
        page.evaluate("""() => {
          const test = window.actionPanelBrowser;
          test.view.self.decision = null;
          test.view.self.callOptions = [];
          test.view.turnPlayerId = 0;
          test.view.phase = 'awaiting-discard';
          test.update();
        }""")
        assert page.evaluate("""() => {
          const root = document.querySelector('[data-browser-action-panel]').children[1];
          return root.querySelector('[data-panel-part="call-controls"]').hidden &&
            !root.innerText.includes('鳴き判断の残り');
        }""")

        page.evaluate("""() => {
          const test = window.actionPanelBrowser;
          test.view.self.decision = { windowId: 'ron-1', type: 'ron', expiresAt: Date.now() + 10000, expectedGameRevision: 3, answered: false };
          test.view.self.canRon = true;
          test.view.self.ronTile = test.tile;
          test.update(null, false, false, false, 10);
        }""")
        assert page.evaluate("""() => {
          const root = document.querySelector('[data-browser-action-panel]').children[1];
          return (root.innerText.match(/ロン判断の残り/gu) || []).length === 1 &&
            root.querySelector('[data-panel-part="action-status"]').innerText === 'ロン判断を待っています。';
        }""")
        ron_group = online_panel.locator('[data-panel-part="ron-controls"]')
        ron_geometry = decision_metrics(ron_group)
        assert ron_geometry['status'] is not None
        assert_decisions_match(pon_geometry, ron_geometry)
        if width == 375:
            online_panel.screenshot(path=str(out / '375-online-ron.png'))
        print(f'Online decision parity {width}x844: {json.dumps(ron_geometry)}')
        assert ron_group.locator('[data-panel-part]').all_inner_texts() == ['ロン判断の残り 10 秒です。', 'ロン和了', '見逃す']
        assert ron_group.locator('svg, [data-panel-part="ron-target"]').count() == 0
        page.evaluate("window.actionPanelBrowser.update(null, false, false, false, 9)")
        assert ron_group.locator('[data-panel-part="ron-status"]').inner_text() == 'ロン判断の残り 9 秒です。'
        for action in ('ron', 'pass-ron'):
            ron_group.locator(f'[data-panel-part="{action}"]').click()
            assert page.evaluate("window.actionPanelBrowser.onlineEvents.at(-1)") == {'type': action}
        page.evaluate("""() => {
          const test = window.actionPanelBrowser;
          test.update(null, false, false, false, 0);
        }""")
        assert page.locator('[data-browser-action-panel] [data-panel-part="ron-controls"]').nth(1).is_visible()
        assert page.locator('[data-browser-action-panel] [data-panel-part="ron"]').nth(1).is_disabled()
        assert '判断期限が過ぎました' in page.locator('[data-browser-action-panel] [data-panel-part="ron-status"]').nth(1).inner_text()
        assert '残り' not in page.locator('[data-browser-action-panel] [data-panel-part="ron-status"]').nth(1).inner_text()
        assert '残り' not in page.locator('[data-browser-action-panel] [data-panel-part="action-status"]').nth(1).inner_text()

        page.evaluate("""() => {
          const test = window.actionPanelBrowser;
          test.view.self.decision = null;
          test.view.status = 'round-ended';
          test.view.result = {};
          test.view.turnPlayerId = 0;
          test.update();
        }""")
        assert page.locator('[data-browser-action-panel] [data-panel-part="show-result"]').nth(1).is_visible()
        assert page.locator('[data-browser-action-panel] [data-panel-part="next-round"]').nth(1).is_visible()
        online_panel.locator('[data-panel-part="next-round"]').click()
        online_events = page.evaluate("window.actionPanelBrowser.onlineEvents")
        assert online_events[-1] == {'type': 'next-round'}, online_events

        layout = page.evaluate("""() => {
          const host = document.querySelector('[data-browser-action-panel]');
          const roots = [...host.children];
          return roots.map(root => ({
            width: root.getBoundingClientRect().width,
            overflow: root.scrollWidth > root.clientWidth,
            buttons: [...root.querySelectorAll('button')].filter(button => !button.closest('[hidden]')).map(button => {
              const box = button.getBoundingClientRect();
              return { left: box.left, right: box.right, width: box.width, height: box.height };
            }),
          }));
        }""")
        assert all(panel['width'] <= width and not panel['overflow'] for panel in layout), (width, layout)
        assert all(button['left'] >= 0 and button['right'] <= width and button['width'] >= 44 and button['height'] >= 44
                   for panel in layout for button in panel['buttons']), (width, layout)
        assert not errors, errors
        reports.append({'width': width, 'browser': browser_name, 'result': 'passed', 'checks': ['legal-only', 'shared-renderer', 'mode-handler-delegation', 'pending', 'call-single-countdown-and-position', 'countdown-update', 'ron-timeout-without-countdown', 'result-actions', 'mobile-layout', 'non-public-opponent-id-not-rendered']})
        print(f'{width}px: passed', flush=True)
        page.close()
    browser.close()

(out / 'report.json').write_text(json.dumps(reports, ensure_ascii=False, indent=2))
print(json.dumps(reports, ensure_ascii=False))
