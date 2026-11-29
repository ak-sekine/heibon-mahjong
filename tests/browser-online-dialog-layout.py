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

    reports = []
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
                  for (const [wind, name] of [['東', 'テストホスト'], ['南', 'テスト参加者'], ['西', '空席'], ['北', '空席']]) {
                    const row = document.createElement('li');
                    const windLabel = document.createElement('span');
                    windLabel.className = 'online-seat-wind';
                    windLabel.textContent = wind;
                    const content = document.createElement('div');
                    content.className = `online-seat-content${name === '空席' ? ' is-empty' : ''}`;
                    const playerName = document.createElement('span');
                    playerName.className = 'online-seat-name';
                    playerName.textContent = name;
                    content.append(playerName);
                    row.append(windLabel, content);
                    seats.append(row);
                  }
                  dialog.querySelector('#online-ready').hidden = true;
                  dialog.querySelector('#online-finalize').hidden = false;
                  dialog.querySelector('#online-finalize').disabled = true;
                  dialog.querySelector('#online-room-expiry').textContent = '2026/10/27 14:00';
                  dialog.showModal();
                }''')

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

            page.screenshot(path=str(OUT / f'online-dialog-{name}-{width}-{BROWSER_NAME}.png'))
            reports.append({'dialog': name, 'viewport': f'{width}x{height}', **layout})
            page.locator(close_selector).click()
            assert page.locator(dialog_selector).evaluate('dialog => !dialog.open'), f'{name} close button did not close at {width}px'

    report = {'browser': BROWSER_NAME, 'url': BASE_URL, 'cssAssets': css_assets, 'layouts': reports}
    print(json.dumps(report, ensure_ascii=False))
    (OUT / f'online-dialog-layout-{BROWSER_NAME}.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    page.close()
    browser.close()
