"""Check the built online dialogs in WebKit at mobile widths."""
import json
import os
import pathlib
from playwright.sync_api import sync_playwright

BASE_URL = os.environ.get('HEIBON_PRODUCTION_URL', 'http://127.0.0.1:4174/heibon-mahjong/')
BROWSER_NAME = os.environ.get('HEIBON_BROWSER', 'webkit')
OUT = pathlib.Path(os.environ.get('HEIBON_SCREENSHOTS', '/tmp/heibon-table-ui'))
OUT.mkdir(parents=True, exist_ok=True)

VIEWPORTS = [(320, 568), (375, 667), (390, 844), (430, 932),
             (667, 375), (844, 390), (768, 1024), (1024, 768),
             (1280, 800), (1440, 900)]
DIALOGS = [
    ('create', '#online-create-dialog', '#online-create-cancel', '#online-create-open'),
    ('join', '#online-join-dialog', '#online-join-close', '#online-join-open'),
    ('waiting', '#online-dialog', '#online-close', None),
]


def measure_waiting_room_seats(page):
    return page.locator('#online-seats').evaluate(r'''seats => {
      const bounds = element => {
        const {left, right, top, bottom, width, height} = element.getBoundingClientRect();
        return {left, right, top, bottom, width, height};
      };
      const textRects = (element, clipToElement = false) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const box = element.getBoundingClientRect();
        return [...range.getClientRects()].map(rect => {
          const left = clipToElement ? Math.max(rect.left, box.left) : rect.left;
          const right = clipToElement ? Math.min(rect.right, box.right) : rect.right;
          const top = clipToElement ? Math.max(rect.top, box.top) : rect.top;
          const bottom = clipToElement ? Math.min(rect.bottom, box.bottom) : rect.bottom;
          return {left, right, top, bottom, width:Math.max(0, right-left), height:Math.max(0, bottom-top)};
        }).filter(rect => rect.width > 0 && rect.height > 0);
      };
      const overlaps = (first, second) =>
        Math.min(first.right, second.right) - Math.max(first.left, second.left) > .5 &&
        Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top) > .5;
      const rows = [...seats.querySelectorAll(':scope > li')].map(row => {
        const wind = row.querySelector('.online-seat-wind');
        const name = row.querySelector('.online-seat-name');
        const role = row.querySelector('.online-seat-role');
        const status = row.querySelector('.online-seat-status');
        const empty = row.querySelector('.online-seat-content.is-empty');
        const rowBox = bounds(row);
        const rowStyle = getComputedStyle(row);
        const rowTemplate = rowStyle.gridTemplateColumns;
        const listTemplate = getComputedStyle(seats).gridTemplateColumns;
        const trackPixels = template => {
          const first = template.match(/^\s*(?:subgrid\s+)?([\d.]+)px/);
          return first ? Number(first[1]) : null;
        };
        const windTrackWidth = rowTemplate.startsWith('subgrid')
          ? trackPixels(listTemplate) : trackPixels(rowTemplate);
        const windTrackLeft = rowBox.left +
          (parseFloat(rowStyle.borderLeftWidth) || 0) +
          (parseFloat(rowStyle.paddingLeft) || 0);
        const labels = [
          ['wind', wind, false], ['name', name, true], ['role', role, false],
          ['status', status, false], ['empty', empty, false],
        ].filter(([, element]) => element && element.getClientRects().length > 0);
        const text = labels.map(([kind, element, clipped]) => ({
          kind,
          value: element.textContent.trim(),
          element: bounds(element),
          textRects: textRects(element, clipped),
          clippedByEllipsis: kind === 'name' && element.scrollWidth > element.clientWidth &&
            getComputedStyle(element).textOverflow === 'ellipsis',
          whiteSpace: getComputedStyle(element).whiteSpace,
        }));
        const visibleRects = text.flatMap(part => part.textRects.map(rect => ({kind:part.kind, ...rect})));
        const collisions = [];
        for (let first = 0; first < visibleRects.length; first++) {
          for (let second = first + 1; second < visibleRects.length; second++) {
            if (visibleRects[first].kind !== visibleRects[second].kind && overlaps(visibleRects[first], visibleRects[second])) {
              collisions.push({first:visibleRects[first], second:visibleRects[second]});
            }
          }
        }
        const windText = text.find(part => part.kind === 'wind')?.textRects ?? [];
        const rowTextFits = visibleRects.every(rect => rect.left >= rowBox.left - .5 && rect.right <= rowBox.right + .5 &&
          rect.top >= rowBox.top - .5 && rect.bottom <= rowBox.bottom + .5);
        const cellTextFits = text.filter(part => !['name', 'wind'].includes(part.kind)).every(part =>
          part.textRects.length > 0 && part.textRects.every(rect => rect.left >= part.element.left - .5 &&
            rect.right <= part.element.right + .5 && rect.top >= part.element.top - .5 && rect.bottom <= part.element.bottom + .5));
        const windFitsTrack = windText.length > 0 && windTrackWidth !== null && windText.every(rect =>
          rect.left >= windTrackLeft - .5 && rect.right <= windTrackLeft + windTrackWidth + .5);
        return {
          kind:row.dataset.kind,
          rowText:row.innerText,
          rowBounds:rowBox,
          rowTemplate,
          listTemplate,
          windTrackLeft,
          windTrackWidth,
          windText,
          windVisible:wind.getClientRects().length > 0,
          text,
          windFitsTrack,
          rowTextFits,
          cellTextFits,
          noTextOverlap:collisions.length === 0,
          collisions,
          rowScrollWidth:row.scrollWidth,
          rowClientWidth:row.clientWidth,
        };
      });
      const namedRows = rows.filter(row => row.text.some(part => part.kind === 'name'));
      const nameStarts = namedRows.map(row => row.text.find(part => part.kind === 'name').element.left);
      return {
        locale:document.documentElement.lang,
        viewport:{width:innerWidth, height:innerHeight},
        assigned:seats.dataset.assigned,
        documentWidth:document.documentElement.scrollWidth,
        dialogWidth:seats.closest('dialog').scrollWidth,
        dialogClientWidth:seats.closest('dialog').clientWidth,
        listWidth:seats.scrollWidth,
        listClientWidth:seats.clientWidth,
        nameStarts,
        namesAligned:nameStarts.length > 0 && Math.max(...nameStarts)-Math.min(...nameStarts) <= .5,
        rows,
      };
    }''')


def waiting_room_seat_geometry_failures(layout):
    failures = []
    if layout['assigned'] != 'true':
        failures.append('assigned seat layout was not active')
    if len(layout['rows']) != 4:
        failures.append(f"expected four seat rows, got {len(layout['rows'])}")
    if layout['documentWidth'] > layout['viewport']['width'] + 1:
        failures.append('document has horizontal overflow')
    if layout['dialogWidth'] > layout['dialogClientWidth'] + 1:
        failures.append('waiting dialog has horizontal overflow')
    if layout['listWidth'] > layout['listClientWidth'] + 1:
        failures.append('seat list has horizontal overflow')
    if not layout['namesAligned']:
        failures.append('player names do not start at a common column')
    for index, row in enumerate(layout['rows'], start=1):
        if not row['windFitsTrack']:
            failures.append(f'row {index} direction text exceeds its grid column')
        if not row['rowTextFits']:
            failures.append(f'row {index} text exceeds the row bounds')
        if not row['cellTextFits']:
            failures.append(f'row {index} text exceeds its role or status cell')
        if not row['noTextOverlap']:
            failures.append(f'row {index} visible text fragments overlap')
        if row['rowScrollWidth'] > row['rowClientWidth'] + 1:
            failures.append(f'row {index} has horizontal overflow')
    return failures


def assert_waiting_room_seats_unoverlapped(layout):
    failures = waiting_room_seat_geometry_failures(layout)
    assert not failures, f'{"; ".join(failures)}: {json.dumps(layout, ensure_ascii=False)}'


def assert_unassigned_waiting_room_has_no_winds(layout):
    assert layout['assigned'] == 'false', layout
    assert all(not row['windVisible'] and not any(part['kind'] == 'wind' for part in row['text'])
               for row in layout['rows']), f'unassigned seats exposed a direction label: {json.dumps(layout, ensure_ascii=False)}'
    assert layout['documentWidth'] <= layout['viewport']['width'] + 1, layout
    assert layout['dialogWidth'] <= layout['dialogClientWidth'] + 1, layout
    assert layout['listWidth'] <= layout['listClientWidth'] + 1, layout
    assert layout['namesAligned'], layout
    assert all(row['rowTextFits'] and row['cellTextFits'] and row['noTextOverlap'] and
               row['rowScrollWidth'] <= row['rowClientWidth'] + 1 for row in layout['rows']), layout


def summarize_waiting_room_seats(layout, browser, scenario):
    return {
        'browser':browser,
        'locale':layout['locale'],
        'scenario':scenario,
        'viewport':layout['viewport'],
        'grid':layout['rows'][0]['rowTemplate'] if layout['rows'] else None,
        'listGrid':layout['rows'][0]['listTemplate'] if layout['rows'] else None,
        'nameStarts':layout['nameStarts'],
        'namesAligned':layout['namesAligned'],
        'windWidths':[row['windTrackWidth'] for row in layout['rows']],
        'rows':[{
            'kind':row['kind'],
            'rowText':row['rowText'],
            'windTrack':[row['windTrackLeft'],row['windTrackWidth']],
            'windTextRects':row['windText'],
            'labels':[{'kind':part['kind'],'value':part['value'],
                'element':part['element'],'textRects':part['textRects'],
                'clippedByEllipsis':part['clippedByEllipsis']} for part in row['text']],
            'noTextOverlap':row['noTextOverlap'],
        } for row in layout['rows']],
    }


def measure_waiting_room_scroll(page):
    return page.locator('#online-room-content').evaluate(r'''content => {
      const dialog = document.querySelector('#online-dialog');
      const actions = dialog.querySelector('#online-actions');
      const bounds = element => {
        const {left, right, top, bottom, width, height} = element.getBoundingClientRect();
        return {left, right, top, bottom, width, height};
      };
      const clip = bounds(content);
      const actionBefore = bounds(actions);
      const maximum = Math.max(0, content.scrollHeight - content.clientHeight);
      const seats = [...dialog.querySelectorAll('#online-seats > li')];
      content.scrollTop = maximum;
      const lastSeat = bounds(seats.at(-1));
      const actionAfter = bounds(actions);
      const buttons = [...actions.querySelectorAll('button:not([hidden])')].map(bounds);
      const inside = box => box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight;
      return {
        viewport:{width:innerWidth,height:innerHeight},
        contentHeight:content.clientHeight, contentScrollHeight:content.scrollHeight,
        scrollTop:content.scrollTop, maximumScroll:maximum,
        lastSeat, clip,
        lastSeatVisible:lastSeat.top >= clip.top - .5 && lastSeat.bottom <= clip.bottom + .5,
        actionBefore, actionAfter,
        actionStayedPut:Math.abs(actionBefore.top-actionAfter.top) <= .5 && Math.abs(actionBefore.bottom-actionAfter.bottom) <= .5,
        actionsVisible:inside(actionAfter) && buttons.every(inside),
      };
    }''')


def assert_waiting_room_scroll_is_operable(layout):
    if layout['maximumScroll'] > 1:
        assert layout['scrollTop'] >= layout['maximumScroll'] - 1, layout
        assert layout['lastSeatVisible'], layout
    else:
        assert layout['lastSeatVisible'], layout
    assert layout['actionStayedPut'] and layout['actionsVisible'], layout


def verify_focus_outline(page, selector, name, width):
    page.locator(selector).focus()
    focus = page.locator(selector).evaluate('''element => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      const content = element.closest('.dialog-scroll-content');
      const contentStyle = content ? getComputedStyle(content) : null;
      const outlineWidth = parseFloat(style.outlineWidth) || 0;
      const outlineOffset = parseFloat(style.outlineOffset) || 0;
      const extent = outlineWidth + outlineOffset;
      const painted = {left: rect.left - extent, right: rect.right + extent, top: rect.top - extent, bottom: rect.bottom + extent};
      const clippingAncestors = [];
      for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
        const ancestorStyle = getComputedStyle(ancestor);
        const box = ancestor.getBoundingClientRect();
        const borderLeft = parseFloat(ancestorStyle.borderLeftWidth) || 0;
        const borderRight = parseFloat(ancestorStyle.borderRightWidth) || 0;
        const borderTop = parseFloat(ancestorStyle.borderTopWidth) || 0;
        const borderBottom = parseFloat(ancestorStyle.borderBottomWidth) || 0;
        const clipsX = ['hidden', 'clip', 'auto', 'scroll'].includes(ancestorStyle.overflowX);
        const clipsY = ['hidden', 'clip', 'auto', 'scroll'].includes(ancestorStyle.overflowY);
        if (clipsX || clipsY) clippingAncestors.push({
          id: ancestor.id || ancestor.className || ancestor.tagName,
          clipsX, clipsY,
          left: box.left + borderLeft, right: box.right - borderRight,
          top: box.top + borderTop, bottom: box.bottom - borderBottom,
          overflowX: ancestorStyle.overflowX, overflowY: ancestorStyle.overflowY,
        });
      }
      return {
        focusVisible: element.matches(':focus-visible'), outlineStyle: style.outlineStyle,
        outlineColor: style.outlineColor, outlineWidth: style.outlineWidth, outlineOffset: style.outlineOffset,
        input: {left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom},
        contentWidth: content ? content.clientWidth : null,
        contentPaddingLeft: contentStyle ? parseFloat(contentStyle.paddingLeft) : 0,
        contentPaddingRight: contentStyle ? parseFloat(contentStyle.paddingRight) : 0,
        painted, clippingAncestors,
      };
    }''')
    assert focus['focusVisible'], f'{name} input did not receive keyboard-visible focus at {width}px: {focus}'
    assert focus['outlineStyle'] != 'none' and focus['outlineColor'] == 'rgb(130, 220, 255)', f'{name} focus outline changed at {width}px: {focus}'
    if focus['contentWidth'] is not None:
        available_content_width = focus['contentWidth'] - focus['contentPaddingLeft'] - focus['contentPaddingRight']
        assert abs((focus['input']['right'] - focus['input']['left']) - available_content_width) <= 1, f'{name} input did not use the full available scroll-content width at {width}px: {focus}'
    for clip in focus['clippingAncestors']:
        if clip['clipsX']:
            assert focus['painted']['left'] >= clip['left'] - 0.5 and focus['painted']['right'] <= clip['right'] + 0.5, f'{name} focus outline exceeds horizontal clip area at {width}px: {focus}'
        if clip['clipsY']:
            assert focus['painted']['top'] >= clip['top'] - 0.5 and focus['painted']['bottom'] <= clip['bottom'] + 0.5, f'{name} focus outline exceeds vertical clip area at {width}px: {focus}'
    page.screenshot(path=str(OUT / f'online-dialog-focus-{name}-{width}-{BROWSER_NAME}.png'))

with sync_playwright() as playwright:
    browser = getattr(playwright, BROWSER_NAME).launch()
    page = browser.new_page(locale='ja-JP', viewport={'width': 390, 'height': 844}, device_scale_factor=1)
    page.goto(BASE_URL, wait_until='networkidle')
    css_assets = page.evaluate("""() => performance.getEntriesByType('resource')
      .map(entry => entry.name)
      .filter(url => new URL(url).pathname.match(/\\/assets\\/main-[^/]+\\.css$/))""")
    assert css_assets, f'production CSS asset was not loaded from {BASE_URL}'

    def switch_locale(locale):
        if page.evaluate('document.documentElement.lang') == locale:
            return
        if page.locator('#main-menu-items').is_hidden():
            page.locator('#main-menu-toggle').click()
        page.locator(f'#menu-language-{locale}').click()
        page.wait_for_function('(locale) => document.documentElement.lang === locale', arg=locale)
        if page.locator('#main-menu-toggle').get_attribute('aria-expanded') == 'true':
            page.locator('#main-menu-toggle').click()

    def set_waiting_seat_fixture(locale, variant, *, show_dialog=False):
        page.evaluate('''([locale, variant, showDialog]) => {
          const seats = document.querySelector('#online-seats');
          const assigned = variant !== 'unassigned';
          seats.dataset.assigned = String(assigned);
          const examples = {
            ja: {
              reported: [
                ['東','自分','（自分・ホスト）','接続中・準備完了','human'],
                ['南','CPU2','','','cpu'], ['西','CPU1','','','cpu'],
                ['北','English','','切断中・未準備','human'],
              ],
              long: [
                ['東','日本語の長いホスト表示名を確認するためのテスト','（自分・ホスト）','接続中・準備完了','human'],
                ['南','CPU2','','','cpu'], ['西','CPU1','','','cpu'],
                ['北','Long English Player Display Name','','切断中・未準備','human'],
              ],
              empty: [
                ['東','自分','（自分・ホスト）','接続中・準備完了','human'],
                ['南','CPU2','','','cpu'], ['西','CPU1','','','cpu'], ['北','空席','','','empty'],
              ],
            },
            en: {
              reported: [
                ['East','You','(You · Host)','Connected · Ready','human'],
                ['South','CPU2','','','cpu'], ['West','CPU1','','','cpu'],
                ['North','English','','Disconnected · Not ready','human'],
              ],
              long: [
                ['East','日本語の長いホスト表示名を確認するためのテスト','(You · Host)','Connected · Ready','human'],
                ['South','CPU2','','','cpu'], ['West','CPU1','','','cpu'],
                ['North','A Very Long English Player Display Name','','Disconnected · Not ready','human'],
              ],
              empty: [
                ['East','You','(You · Host)','Connected · Ready','human'],
                ['South','CPU2','','','cpu'], ['West','CPU1','','','cpu'], ['North','Empty seat','','','empty'],
              ],
            },
          };
          seats.replaceChildren();
          const fixtureVariant = variant === 'unassigned' ? 'empty' : variant;
          for (const [wind, name, role, status, kind] of examples[locale][fixtureVariant]) {
            const row = document.createElement('li');
            row.dataset.kind = kind;
            const direction = document.createElement('span');
            direction.className = 'online-seat-wind';
            direction.textContent = assigned ? wind : '';
            direction.hidden = !assigned;
            const content = document.createElement('div');
            content.className = `online-seat-content${kind === 'empty' ? ' is-empty' : ''}`;
            if (kind === 'empty') {
              content.textContent = name;
            } else {
              const playerLine = document.createElement('div');
              playerLine.className = 'online-seat-player-line';
              const playerName = document.createElement('span');
              playerName.className = 'online-seat-name';
              playerName.textContent = name;
              playerLine.append(playerName);
              if (role) {
                const roleLabel = document.createElement('span');
                roleLabel.className = 'online-seat-role';
                roleLabel.textContent = role;
                playerLine.append(roleLabel);
              }
              content.append(playerLine);
              if (status) {
                const statusLabel = document.createElement('span');
                statusLabel.className = 'online-seat-status';
                statusLabel.textContent = status;
                content.append(statusLabel);
              }
            }
            row.append(direction, content);
            seats.append(row);
          }
          if (showDialog) document.querySelector('#online-dialog').showModal();
        }''', [locale, variant, show_dialog])

    reports = []
    seat_geometry_reports = []
    legacy_probe_reports = []
    for width, height in VIEWPORTS:
        page.set_viewport_size({'width': width, 'height': height})
        for name, dialog_selector, close_selector, open_selector in DIALOGS:
            if open_selector:
                if page.locator('#main-menu-items').is_hidden():
                    page.locator('#main-menu-toggle').click()
                page.locator(open_selector).click()
                input_selectors = {'create': ['#online-create-name'], 'join': ['#online-join-name', '#online-join-code']}[name]
                for input_selector in input_selectors:
                    verify_focus_outline(page, input_selector, input_selector.lstrip('#'), width)
            else:
                page.locator(dialog_selector).evaluate('''dialog => {
                  dialog.querySelector('#online-status').hidden = true;
                  dialog.querySelector('#online-room').hidden = false;
                  dialog.querySelector('#online-room-code').textContent = 'ABC234';
                  dialog.querySelector('#online-room-format').textContent = '対局形式：東風戦';
                  dialog.querySelector('#online-connection').hidden = false;
                  dialog.querySelector('#online-connection').textContent = '接続中';
                  const seats = dialog.querySelector('#online-seats');
                  seats.replaceChildren();
                  dialog.querySelector('#online-ready').hidden = true;
                  dialog.querySelector('#online-finalize').hidden = false;
                  dialog.querySelector('#online-finalize').disabled = true;
                  dialog.querySelector('#online-room-expiry').textContent = '2026/10/27 14:00';
                }''')
                set_waiting_seat_fixture('ja', 'reported', show_dialog=True)

            if name == 'create':
                assert page.locator('#online-create-close').count() == 0
                assert page.locator('#online-create-dialog h2').inner_text() == '新しくルームを作る'
                for selector in ['#online-create-cancel', '#online-create']:
                    button = page.locator(selector)
                    assert button.is_visible(), (name, width, selector)
                    box = button.bounding_box()
                    assert box and box['x'] >= 0 and box['x'] + box['width'] <= width and box['height'] >= 44, (name, width, selector, box)
                page.locator(close_selector).click()
                continue

            layout = page.locator(dialog_selector).evaluate('''dialog => {
              const close = dialog.querySelector('.online-dialog-close');
              const header = close.parentElement;
              const title = header.querySelector('h2');
              const buttonBox = close.getBoundingClientRect();
              const dialogBox = dialog.getBoundingClientRect();
              const titleBox = title.getBoundingClientRect();
              const titleRange = document.createRange();
              titleRange.selectNodeContents(title);
              const titleTextRects = [...titleRange.getClientRects()];
              const text = close.firstChild;
              const range = document.createRange();
              range.selectNodeContents(close);
              const textRects = [...range.getClientRects()];
              const glyphTops = [];
              for (let index = 0; index < text.textContent.length; index++) {
                const glyph = document.createRange();
                glyph.setStart(text, index);
                glyph.setEnd(text, index + 1);
                glyphTops.push(glyph.getBoundingClientRect().top);
              }
              const style = getComputedStyle(close);
              const headerStyle = getComputedStyle(header);
              const titleStyle = getComputedStyle(title);
              const contentWidth = buttonBox.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth);
              const textBox = range.getBoundingClientRect();
              const visibleButtons = [...dialog.querySelectorAll('button:not([hidden])')].map(button => {
                const box = button.getBoundingClientRect();
                return {id: button.id, left: box.left, right: box.right, width: box.width, height: box.height};
              });
              return {
                label: text.textContent,
                lineBoxes: textRects.length,
                textWidth: textBox.width,
                contentWidth,
                textFitsContent: textBox.width <= contentWidth + 0.5,
                glyphTops,
                oneVisualLine: glyphTops.length > 0 && glyphTops.every(top => Math.abs(top - glyphTops[0]) < 1),
                whiteSpace: style.whiteSpace,
                width: style.width,
                minWidth: style.minWidth,
                maxWidth: style.maxWidth,
                padding: style.padding,
                boxSizing: style.boxSizing,
                flexGrow: style.flexGrow,
                flexShrink: style.flexShrink,
                flexBasis: style.flexBasis,
                headerDisplay: headerStyle.display,
                titleMinWidth: titleStyle.minWidth,
                titleRight: titleBox.right,
                titleTextRects: titleTextRects.map(rect => ({left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom})),
                closeLeft: buttonBox.left,
                closeRight: buttonBox.right,
                closeHeight: buttonBox.height,
                dialogLeft: dialogBox.left,
                dialogRight: dialogBox.right,
                insideDialog: buttonBox.left >= dialogBox.left && buttonBox.right <= dialogBox.right,
                titleDoesNotOverlap: titleTextRects.length > 0 && titleTextRects.every(rect => rect.right <= buttonBox.left),
                dialogInsideViewport: dialogBox.left >= 0 && dialogBox.right <= innerWidth && dialogBox.top >= 0 && dialogBox.bottom <= innerHeight,
                noHorizontalOverflow: dialog.scrollWidth <= dialog.clientWidth && document.documentElement.scrollWidth <= innerWidth,
                visibleButtonsFit: visibleButtons.every(button => button.left >= dialogBox.left && button.right <= dialogBox.right && button.height >= 44),
                visibleButtons,
              };
            }''')
            assert layout['label'] == '閉じる', f'{name} close button label changed at {width}px: {layout}'
            assert layout['whiteSpace'] == 'nowrap', f'{name} close button allows wrapping at {width}px: {layout}'
            assert layout['lineBoxes'] == 1 and layout['oneVisualLine'], f'{name} close label is not one actual text line at {width}px: {layout}'
            assert layout['textFitsContent'], f'{name} close label does not fit inside the button at {width}px: {layout}'
            assert layout['flexShrink'] == '0', f'{name} close button can shrink in its flex header at {width}px: {layout}'
            expected_header_display = 'grid' if name == 'waiting' else 'flex'
            assert layout['headerDisplay'] == expected_header_display and layout['titleMinWidth'] == '0px', f'{name} header does not allow the title to shrink safely at {width}px: {layout}'
            assert layout['closeHeight'] >= 44 and layout['insideDialog'], f'{name} close button is outside its dialog or undersized at {width}px: {layout}'
            assert layout['titleDoesNotOverlap'], f'{name} title overlaps its close button at {width}px: {layout}'
            assert layout['dialogInsideViewport'], f'{name} dialog exceeds the viewport at {width}px: {layout}'
            assert layout['noHorizontalOverflow'], f'{name} dialog overflows horizontally at {width}px: {layout}'
            assert layout['visibleButtonsFit'], f'{name} operation button does not fit at {width}px: {layout}'

            if name == 'waiting':
                waiting_layout = page.locator(dialog_selector).evaluate('''dialog => {
                  const selectors = ['#online-close', '#online-copy-code', '#online-confirm-rules'];
                  const buttons = selectors.map(selector => {
                    const button = dialog.querySelector(selector);
                    const box = button.getBoundingClientRect();
                    const style = getComputedStyle(button);
                    const range = document.createRange();
                    range.selectNodeContents(button);
                    const textBox = range.getBoundingClientRect();
                    return {
                      id: button.id, label: button.textContent.trim(),
                      left: box.left, right: box.right, width: box.width, height: box.height,
                      textWidth: textBox.width, textHeight: textBox.height,
                      textLines: range.getClientRects().length,
                      textFits: textBox.left >= box.left && textBox.right <= box.right && button.scrollWidth <= button.clientWidth,
                      fontFamily: style.fontFamily, fontSize: style.fontSize, fontWeight: style.fontWeight,
                      lineHeight: style.lineHeight, borderRadius: style.borderRadius,
                      padding: style.padding, whiteSpace: style.whiteSpace,
                    };
                  });
                  const code = dialog.querySelector('#online-room-code');
                  const codeRow = dialog.querySelector('.online-room-code-row');
                  const copy = dialog.querySelector('#online-copy-code');
                  const expiry = dialog.querySelector('#online-room-expiry');
                  const codeRange = document.createRange();
                  codeRange.selectNodeContents(code);
                  const expiryRange = document.createRange();
                  expiryRange.selectNodeContents(expiry);
                  const expiryRow = expiry.closest('.online-room-expiry-row');
                  const expiryRowBox = expiryRow.getBoundingClientRect();
                  const codeText = codeRange.getBoundingClientRect();
                  const copyBox = copy.getBoundingClientRect();
                  return {
                    buttons,
                    code: code.textContent.trim(), codeTextWidth: codeText.width,
                    codeFits: codeRange.getClientRects().length === 1 && codeRow.scrollWidth <= codeRow.clientWidth && codeText.left >= codeRow.getBoundingClientRect().left && codeText.right <= copyBox.left,
                    expiry: expiry.textContent.trim(), expiryVisible: expiry.getClientRects().length === 1 && expiryRange.getBoundingClientRect().right <= expiryRowBox.right,
                    dialogScrollWidth: dialog.scrollWidth, dialogClientWidth: dialog.clientWidth,
                    documentScrollWidth: document.documentElement.scrollWidth,
                    viewportWidth: innerWidth,
                  };
                }''')
                buttons = waiting_layout['buttons']
                assert max(button['right'] for button in buttons) - min(button['right'] for button in buttons) <= 0.5, f'waiting operation buttons do not share a right edge at {width}px: {waiting_layout}'
                assert max(button['width'] for button in buttons) - min(button['width'] for button in buttons) <= 0.5, f'waiting operation button widths differ at {width}px: {waiting_layout}'
                assert max(button['height'] for button in buttons) - min(button['height'] for button in buttons) <= 0.5 and min(button['height'] for button in buttons) >= 44, f'waiting operation button heights differ or are under 44px at {width}px: {waiting_layout}'
                assert len({(button['fontFamily'], button['fontSize'], button['fontWeight'], button['lineHeight'], button['borderRadius'], button['padding']) for button in buttons}) == 1, f'waiting operation button typography or shape differs at {width}px: {waiting_layout}'
                assert all(button['whiteSpace'] == 'nowrap' and button['textLines'] == 1 and button['textFits'] for button in buttons), f'waiting operation label wraps or clips at {width}px: {waiting_layout}'
                assert waiting_layout['code'] == 'ABC234' and waiting_layout['codeFits'], f'six-character room code is clipped or missing at {width}px: {waiting_layout}'
                assert waiting_layout['expiry'] and waiting_layout['expiryVisible'], f'room expiry is clipped or missing at {width}px: {waiting_layout}'
                assert waiting_layout['dialogScrollWidth'] <= waiting_layout['dialogClientWidth'] and waiting_layout['documentScrollWidth'] <= waiting_layout['viewportWidth'], f'waiting dialog has horizontal overflow at {width}px: {waiting_layout}'
                layout['waitingOperations'] = waiting_layout

                set_waiting_seat_fixture('ja', 'unassigned')
                unassigned_layout = measure_waiting_room_seats(page)
                assert_unassigned_waiting_room_has_no_winds(unassigned_layout)
                if width in (320, 375, 390, 1280):
                    seat_geometry_reports.append({'browser':BROWSER_NAME, 'locale':'ja', 'scenario':'unassigned',
                        'viewport':f'{width}x{height}', 'windsVisible':False,
                        'namesAligned':unassigned_layout['namesAligned']})
                for variant in ('reported', 'long', 'empty'):
                    set_waiting_seat_fixture('ja', variant)
                    geometry = measure_waiting_room_seats(page)
                    assert [row['text'][0]['value'] for row in geometry['rows']] == ['東', '南', '西', '北'], geometry
                    summary = summarize_waiting_room_seats(geometry, BROWSER_NAME, variant)
                    if width in (320, 375, 390, 1280) and variant == 'long':
                        page.screenshot(path=str(OUT / f'online-waiting-seats-{BROWSER_NAME}-{width}x{height}-ja.png'))
                    assert_waiting_room_seats_unoverlapped(geometry)
                    if variant == 'long':
                        scroll = measure_waiting_room_scroll(page)
                        assert_waiting_room_scroll_is_operable(scroll)
                        summary['scroll'] = scroll
                    if width in (320, 375, 390, 1280):
                        seat_geometry_reports.append(summary)

                page.locator('#online-close').click()
                switch_locale('en')
                for variant in ('reported', 'long', 'empty'):
                    set_waiting_seat_fixture('en', variant, show_dialog=variant == 'reported')
                    if variant == 'reported':
                        legacy_columns = page.add_style_tag(content='''
                          #online-seats[data-assigned="true"] { grid-template-columns:none !important; }
                          #online-seats[data-assigned="true"] li {
                            grid-column:auto !important;
                            grid-template-columns:2rem minmax(0,1fr) !important;
                          }
                        ''')
                        legacy_layout = measure_waiting_room_seats(page)
                        legacy_failures = waiting_room_seat_geometry_failures(legacy_layout)
                        legacy_summary = summarize_waiting_room_seats(legacy_layout, BROWSER_NAME, 'pre-fix CSS probe')
                        legacy_summary['expectedFailure'] = 'a direction text range exceeds its 2rem grid column'
                        legacy_summary['failures'] = legacy_failures
                        if width in (320, 375, 390, 1280):
                            legacy_probe_reports.append({
                                'browser':BROWSER_NAME,
                                'viewport':legacy_layout['viewport'],
                                'rows':[{
                                    'wind':row['text'][0]['value'],
                                    'trackLeft':row['windTrackLeft'],
                                    'trackWidth':row['windTrackWidth'],
                                    'textRects':row['windText'],
                                    'fitsTrack':row['windFitsTrack'],
                                } for row in legacy_layout['rows']],
                                'detectedOverflow':any('direction text exceeds its grid column' in failure for failure in legacy_failures),
                            })
                            page.screenshot(path=str(OUT / f'online-waiting-seats-{BROWSER_NAME}-{width}x{height}-en-pre-fix-probe.png'))
                        assert any('direction text exceeds its grid column' in failure for failure in legacy_failures), \
                            f'the pre-fix 2rem direction column was not detected: {json.dumps(legacy_summary, ensure_ascii=False)}'
                        legacy_columns.evaluate('element => element.remove()')
                    geometry = measure_waiting_room_seats(page)
                    assert [row['text'][0]['value'] for row in geometry['rows']] == ['East', 'South', 'West', 'North'], geometry
                    summary = summarize_waiting_room_seats(geometry, BROWSER_NAME, variant)
                    if width in (320, 375, 390, 1280) and variant == 'reported':
                        page.screenshot(path=str(OUT / f'online-waiting-seats-{BROWSER_NAME}-{width}x{height}-en.png'))
                    assert_waiting_room_seats_unoverlapped(geometry)
                    if variant == 'long' and width <= 390:
                        long_names = [part for row in geometry['rows'] for part in row['text'] if part['kind'] == 'name']
                        assert any(part['clippedByEllipsis'] for part in long_names), \
                            f'long player names did not retain the existing ellipsis at {width}px: {json.dumps(summary, ensure_ascii=False)}'
                    if variant == 'long':
                        scroll = measure_waiting_room_scroll(page)
                        assert_waiting_room_scroll_is_operable(scroll)
                        summary['scroll'] = scroll
                    if width in (320, 375, 390, 1280):
                        seat_geometry_reports.append(summary)
                set_waiting_seat_fixture('en', 'unassigned')
                unassigned_layout = measure_waiting_room_seats(page)
                assert_unassigned_waiting_room_has_no_winds(unassigned_layout)
                if width in (320, 375, 390, 1280):
                    seat_geometry_reports.append({'browser':BROWSER_NAME, 'locale':'en', 'scenario':'unassigned',
                        'viewport':f'{width}x{height}', 'windsVisible':False,
                        'namesAligned':unassigned_layout['namesAligned']})
                page.locator('#online-close').click()
                switch_locale('ja')
                set_waiting_seat_fixture('ja', 'reported', show_dialog=True)
            page.screenshot(path=str(OUT / f'online-dialog-{name}-{width}-{BROWSER_NAME}.png'))
            reports.append({'dialog': name, 'viewport': f'{width}x{height}', **layout})
            if page.locator(dialog_selector).evaluate('dialog => dialog.open'):
                page.locator(close_selector).click()
            assert page.locator(dialog_selector).evaluate('dialog => !dialog.open'), f'{name} close button did not close at {width}px'

    report = {'browser': BROWSER_NAME, 'url': BASE_URL, 'cssAssets': css_assets, 'layouts': reports,
              'waitingRoomSeatGeometry':seat_geometry_reports, 'legacy2remProbe':legacy_probe_reports}
    report_path = OUT / f'online-dialog-layout-{BROWSER_NAME}.json'
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    compact_geometry = [{
        'locale':item['locale'],
        'scenario':item['scenario'],
        'viewport':item['viewport'],
        'nameStarts':item.get('nameStarts', []),
        'windTrackWidths':item.get('windWidths', []),
        'directionTextWidths':[
            row['labels'][0]['textRects'][0]['width']
            for row in item.get('rows', []) if row.get('labels') and row['labels'][0]['kind'] == 'wind'
        ],
        'namesAligned':item['namesAligned'],
        'noTextOverlap':all(row['noTextOverlap'] for row in item.get('rows', [])),
    } for item in seat_geometry_reports]
    print(json.dumps({
        'browser':BROWSER_NAME,
        'url':BASE_URL,
        'dialogLayoutsChecked':len(reports),
        'waitingRoomSeatCases':compact_geometry,
        'legacy2remProbe':legacy_probe_reports,
        'fullMeasurements':str(report_path),
    }, ensure_ascii=False, separators=(',',':')), flush=True)
    page.close()
    browser.close()
