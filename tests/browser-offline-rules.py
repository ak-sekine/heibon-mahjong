"""Read-only active offline rules, state isolation, CPU waits, and small screens."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_main_fixtures import fixed_seat_fixture

BASE_URL = os.environ.get('HEIBON_BASE_URL', 'http://127.0.0.1:4173/heibon-mahjong/')
ENGINE = os.environ.get('HEIBON_BROWSER', 'chromium')
OUT = Path(os.environ.get('HEIBON_SCREENSHOTS', '/tmp/heibon-table-ui')) / 'offline-rules'
OUT.mkdir(parents=True, exist_ok=True)

with sync_playwright() as playwright:
    browser = getattr(playwright, ENGINE).launch()
    page = browser.new_page(locale='ja-JP', viewport={'width': 390, 'height': 844}, has_touch=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def controlled_main(route):
        response = route.fetch()
        source = fixed_seat_fixture(response.text(), '''(milliseconds, signal) => new Promise(resolve => {
          window.rulesCpuWait = { signal, resolve };
          signal.addEventListener('abort', resolve, { once: true });
        })''')
        route.fulfill(response=response, body=source)

    page.route('**/src/main.ts', controlled_main)
    page.goto(BASE_URL, wait_until='networkidle')
    page.evaluate('''async () => {
      window.rulesApp = await import('/heibon-mahjong/src/main.ts');
      window.rulesModel = await import('/heibon-mahjong/src/model/rules.ts');
      window.rulesMatches = await import('/heibon-mahjong/src/game/match.ts');
      window.rulesFixtures = await import('/heibon-mahjong/tests/match-fixture.ts');
      window.rulesSummary = await import('/heibon-mahjong/src/rendering/round-win-summary.ts');
      const summary = document.createElement('div');
      window.rulesSummary.renderRoundWinSummary(summary, [{ winnerName: '子', method: 'ron', han: 0, fu: null,
        scoreTier: 'mangan', yakumanCount: 0, points: 8000, yaku: [{ id: 'renhou', yakuman: 0 }],
        doraCounts: { normal: 2, ura: 0, red: 0 } }]);
      window.renhouSummaryText = summary.textContent;
    }''')
    assert '満貫' in page.evaluate('window.renhouSummaryText') and '人和' in page.evaluate('window.renhouSummaryText')
    assert 'ドラ' not in page.evaluate('window.renhouSummaryText') and '0翻' not in page.evaluate('window.renhouSummaryText')
    assert page.locator('#menu-offline-rules').is_hidden(), 'rules offered without an active match'

    def capture_state():
        page.evaluate('''() => {
          const c = window.rulesApp.controller, d = c.diagnosticSnapshot();
          window.rulesBefore = { match: c.match, json: JSON.stringify(c.match), selected: c.selectedTileId,
            progressing: c.progressing, turn: d.cpuTurnId, stage: d.currentStage, wait: window.rulesCpuWait,
            saved: localStorage.getItem('heibon-mahjong-last-rules') };
        }''')

    def assert_same_state():
        result = page.evaluate('''() => {
          const c = window.rulesApp.controller, b = window.rulesBefore, d = c.diagnosticSnapshot();
          return { sameMatch: c.match === b.match, sameState: JSON.stringify(c.match) === b.json,
            sameSelection: c.selectedTileId === b.selected, sameRunner: c.progressing === b.progressing,
            sameTurn: d.cpuTurnId === b.turn, sameStage: d.currentStage === b.stage,
            sameWait: window.rulesCpuWait === b.wait && (!b.wait || !b.wait.signal.aborted),
            sameSaved: localStorage.getItem('heibon-mahjong-last-rules') === b.saved };
        }''')
        assert all(result.values()), result

    def open_rules(expected):
        page.locator('#main-menu-toggle').click()
        page.locator('#menu-offline-rules').click()
        assert page.locator('#main-menu-items').is_hidden()
        assert page.locator('#online-rules-dialog').evaluate('dialog => dialog.open')
        assert page.locator('#online-rules-list dd').first.inner_text() == expected
        assert page.locator('#online-rules-list').get_attribute('aria-label') == '現在の対局で確定したルール'
        assert page.locator('#online-rules-readonly-label').inner_text() == '読み取り専用：現在の対局開始時に確定したルール'
        assert page.locator('#online-rules-dialog input, #online-rules-dialog select, #online-rules-dialog textarea, #online-rules-dialog [contenteditable], #online-rules-dialog button:not(#online-rules-close)').count() == 0
        assert page.locator('#online-rules-list dt').all_text_contents() == [
            '対局形式', 'CPUの強さ', '赤ドラ', '喰いタン', '和了条件', '後付け', 'リーチ', '一発',
            '裏ドラ', 'カンドラ', '通常流局', '親テンパイ連荘', '九種九牌', '四風連打',
            '四家立直', '四開槓', 'アガリやめ', 'テンパイやめ', '特殊形ダブル役満', '人和',
            'パオ', '複数ロン', '三家和流局',
            '対局終了',
        ]
        default_rule_rows = dict(zip(
            page.locator('#online-rules-list dt').all_text_contents(),
            page.locator('#online-rules-list dd').all_text_contents(),
        ))
        assert default_rule_rows['CPUの強さ'] == '標準'
        assert default_rule_rows['親テンパイ連荘'] == 'あり'
        assert all(default_rule_rows[key] == 'あり（途中流局）' for key in ['九種九牌', '四風連打', '四家立直', '四開槓'])
        assert default_rule_rows['アガリやめ'] == 'なし' and default_rule_rows['テンパイやめ'] == 'なし'
        assert default_rule_rows['特殊形ダブル役満'] == ('あり（四暗刻単騎・国士十三面・純正九蓮・大四喜）'
          if page.evaluate("window.rulesModel.rulesForMatch(window.rulesApp.controller.match).doubleYakuman") else 'なし')
        assert default_rule_rows['人和'] == ('あり（子の第一自摸前・鳴きなしの有効ロン、固定満貫）'
          if page.evaluate("window.rulesModel.rulesForMatch(window.rulesApp.controller.match).renhou === 'mangan'") else 'なし')
        assert default_rule_rows['パオ'] == ('あり（大三元・大四喜・四槓子）'
          if page.evaluate('window.rulesModel.rulesForMatch(window.rulesApp.controller.match).pao') else 'なし')
        assert default_rule_rows['複数ロン'] == ('あり（宣言者全員が和了）'
          if page.evaluate('window.rulesModel.rulesForMatch(window.rulesApp.controller.match).multipleRon') else 'なし（頭ハネ）')
        assert default_rule_rows['三家和流局'] == ('あり（3人全員の有効ロン宣言時）'
          if page.evaluate('window.rulesModel.rulesForMatch(window.rulesApp.controller.match).tripleRonAbortiveDraw') else 'なし')
        assert page.evaluate('''() => {
          const expected = window.rulesModel.describeConfirmedRules(window.rulesModel.rulesForMatch(window.rulesApp.controller.match));
          return [...document.querySelectorAll('#online-rules-list .confirmed-rule-row')].every((row, i) =>
            row.querySelector('dt').textContent === expected[i].label && row.querySelector('dd').textContent === expected[i].value);
        }'''), 'viewer differs from the shared rule model'

    def close_rules(escape=False):
        if escape:
            page.keyboard.press('Escape')
        else:
            page.locator('#online-rules-close').click()
        assert not page.locator('#online-rules-dialog').evaluate('dialog => dialog.open')
        page.wait_for_function("document.activeElement.id === 'main-menu-toggle'")
        assert page.locator('#local-table').is_visible()
        assert_same_state()

    def assert_new_game_header_layout(width, height):
        layout = page.locator('#new-game-dialog').evaluate('''dialog => {
          const title = dialog.querySelector('#new-game-title');
          const question = dialog.querySelector('#new-game-question');
          const titleBox = title.getBoundingClientRect();
          const questionBox = question.getBoundingClientRect();
          const titleStyle = getComputedStyle(title);
          const titleRange = document.createRange();
          titleRange.selectNodeContents(title);
          const titleRangeRect = titleRange.getBoundingClientRect();
          return {titleBox: {left:titleBox.left, right:titleBox.right, top:titleBox.top, bottom:titleBox.bottom},
            questionBox: {left:questionBox.left, right:questionBox.right, top:questionBox.top, bottom:questionBox.bottom},
            titleWhiteSpace:titleStyle.whiteSpace,
            titleRangeRect: {left:titleRangeRect.left, right:titleRangeRect.right, top:titleRangeRect.top, bottom:titleRangeRect.bottom},
            titleFits: title.scrollWidth <= title.clientWidth && titleRangeRect.left >= titleBox.left - 1 && titleRangeRect.right <= titleBox.right + 1 && titleRangeRect.top >= titleBox.top - 1 && titleRangeRect.bottom <= titleBox.bottom + 1,
            noHorizontalOverflow: dialog.scrollWidth <= dialog.clientWidth && document.documentElement.scrollWidth <= innerWidth};
        }''')
        assert layout['titleWhiteSpace'] == 'nowrap' and layout['titleFits'], (width, height, layout)
        assert layout['titleBox']['left'] <= layout['questionBox']['left'] + 1, (width, height, layout)
        assert layout['questionBox']['top'] >= layout['titleBox']['bottom'] - 1, (width, height, layout)
        assert layout['questionBox']['right'] <= width + 1 and layout['noHorizontalOverflow'], (width, height, layout)

    for fmt, label in [('tonpu', '東風戦'), ('tonnan', '半荘戦（東南戦）')]:
        page.locator('#main-menu-toggle').click()
        page.locator('#new-game').click()
        assert page.locator('#new-game-dialog #new-game-rules-editor').is_visible()
        for header_width, header_height in [(320, 480), (375, 667), (390, 844)]:
            page.set_viewport_size({'width': header_width, 'height': header_height})
            assert_new_game_header_layout(header_width, header_height)
        page.set_viewport_size({'width': 390, 'height': 844})
        assert page.locator('#rule-settings-dialog').count() == 0, 'standalone rules dialog remained available'
        assert page.locator('#new-game-dialog #new-game-rules').count() == 0, 'offline creation still requires a rules navigation button'
        default_rule_values = {
            'dealerTenpaiRenchan': True,
            'kyuushuKyuuhai': True,
            'fourWinds': True,
            'fourRiichi': True,
            'fourKans': True,
            'agariYame': False,
            'tenpaiYame': False,
            'doubleYakuman': False,
            'renhou': False,
            'pao': False,
            'multipleRon': True,
            'tripleRonAbortiveDraw': False,
        }
        for key, enabled in default_rule_values.items():
            control = page.locator(f'#new-game-rules-editor input[data-rule-key="{key}"]')
            assert control.is_checked() is enabled, f'{key} default was not {enabled}'
        if fmt == 'tonnan':
            page.locator('#new-game-rules-editor input[data-rule-key="doubleYakuman"]').check()
            page.locator('#new-game-rules-editor input[data-rule-key="renhou"]').check()
            page.locator('#new-game-rules-editor input[data-rule-key="pao"]').check()
        page.locator(f'input[name="new-game-rules-editor-match-format"][value="{fmt}"]').check()
        page.locator('#confirm-new-game').click()
        saved_pao = fmt == 'tonnan'
        assert page.evaluate("JSON.parse(localStorage.getItem('heibon-mahjong-last-rules')).rules.pao") is saved_pao
        assert page.evaluate('window.rulesModel.rulesForMatch(window.rulesApp.controller.match).pao') is saved_pao
        # Use the real selection UI; opening rules must not clear the selected tile.
        page.locator('#player-hand button').first.click()
        capture_state()
        open_rules(label)
        assert_same_state()
        close_rules()

        # An unaccepted inline edit is canceled without changing the saved
        # preference or the active match.
        other = 'tonnan' if fmt == 'tonpu' else 'tonpu'
        page.locator('#main-menu-toggle').click()
        page.locator('#new-game').click()
        assert page.locator(f'input[name="new-game-rules-editor-match-format"][value="{fmt}"]').is_checked()
        page.locator(f'input[name="new-game-rules-editor-match-format"][value="{other}"]').check()
        page.locator('#cancel-new-game').click()
        assert page.evaluate('''expected => {
          const saved = JSON.parse(localStorage.getItem('heibon-mahjong-last-rules')).rules;
          return saved.matchFormat === expected.format && saved.pao === expected.pao;
        }''', {'format': fmt, 'pao': fmt == 'tonnan'})
        assert page.locator('#main-menu-toggle').evaluate('element => document.activeElement === element')
        capture_state()
        open_rules(label)
        close_rules(escape=True)

        # The menu remains available after viewing a result and returning to the
        # table, and subsequent rounds retain exactly the started rules.
        page.evaluate('''() => {
          const { controller: c, render } = window.rulesApp;
          c.game = window.rulesFixtures.fixedRound(0, [0]);
          render();
        }''')
        assert page.locator('#show-result').is_visible(), 'settled-round result action is hidden by action-panel layout'
        page.locator('#show-result').click()
        page.locator('#view-table').click()
        capture_state()
        open_rules(label)
        close_rules()
        page.evaluate('''() => { void window.rulesApp.controller.nextRound(); }''')
        page.wait_for_function('!window.rulesApp.controller.progressing')
        capture_state()
        open_rules(label)
        close_rules()

    for width, height in [(320, 480), (375, 547), (390, 844), (430, 932), (844, 390)]:
        page.set_viewport_size({'width': width, 'height': height})
        capture_state()
        open_rules('半荘戦（東南戦）')
        layout = page.locator('#online-rules-dialog').evaluate('''dialog => {
          const list = dialog.querySelector('#online-rules-list'), close = dialog.querySelector('button');
          const box = dialog.getBoundingClientRect(), button = close.getBoundingClientRect();
          const range = document.createRange(); range.selectNodeContents(close);
          list.scrollTop = list.scrollHeight;
          return { fits: box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth,
            noOverflow: dialog.scrollWidth <= dialog.clientWidth && list.scrollWidth <= list.clientWidth && document.documentElement.scrollWidth <= innerWidth,
            closeVisible: button.top >= box.top && button.bottom <= box.bottom && button.height >= 44,
            singleLine: range.getClientRects().length === 1 && getComputedStyle(close).whiteSpace === 'nowrap',
            scrolls: list.scrollTop > 0,
            bottomVisible: list.lastElementChild.lastElementChild.getBoundingClientRect().bottom <= list.getBoundingClientRect().bottom + 1 };
        }''')
        # At small heights all content must be reachable by scrolling; tall
        # screens may fit the complete list without needing a scroll.
        assert all(value for key, value in layout.items() if key != 'scrolls'), (width, height, layout)
        if height <= 547:
            assert layout['scrolls'], (width, height, layout)
        page.screenshot(path=str(OUT / f'{ENGINE}-{width}x{height}.png'), full_page=True)
        close_rules()

    # A controlled CPU timer proves opening/closing does not cancel or restart
    # the runner. Releasing the original wait still resolves the expected win.
    page.set_viewport_size({'width': 390, 'height': 844})
    page.evaluate('''async () => {
      const { cpuTsumoStart } = await import('/heibon-mahjong/tests/cpu-tsumo-fixture.ts');
      const c = window.rulesApp.controller;
      const rules = window.rulesModel.rulesForMatch(c.match);
      c.match = window.rulesMatches.startMatch(cpuTsumoStart(1), rules);
      c.selectedTileId = c.game.players[0].drawnTile.id;
      window.rulesProgress = c.confirm();
    }''')
    page.wait_for_function('window.rulesCpuWait && window.rulesApp.controller.progressing')
    capture_state()
    open_rules('半荘戦（東南戦）')
    assert_same_state()
    close_rules()
    page.evaluate('''async () => { window.rulesCpuWait.resolve(); await window.rulesProgress; }''')
    assert page.evaluate("window.rulesApp.controller.match.status === 'round-ended' && window.rulesApp.controller.game.winResult.winnerId === 1")
    page.locator('#show-result').click()
    page.locator('#view-table').click()
    page.evaluate('''() => { window.rulesApp.controller.clearGame(); window.rulesApp.render(); }''')
    assert page.locator('#menu-offline-rules').is_hidden()
    assert not errors, errors
    browser.close()
    print(f'{ENGINE}: offline Tonpu/Tonnan rules, read-only UI, preference isolation, round/result continuity, CPU wait isolation, and five viewport layouts passed.')
