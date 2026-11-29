#!/usr/bin/env python3
"""English and Japanese startup, live switching, metadata, and responsive UI."""
import os
import re
import json
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


BASE_URL = os.environ.get('HEIBON_PRODUCTION_URL', 'http://127.0.0.1:4174/heibon-mahjong/')
LANGUAGE_KEY = 'heibon-mahjong.locale'
JAPANESE = re.compile(r'[\u3040-\u30ff\u3400-\u9fff]')


def visible_japanese(page, selector):
    """Check rendered text and accessibility labels; tile SVG glyphs are out of scope."""
    return page.locator(selector).evaluate('''root => {
      const japanese = /[\u3040-\u30ff\u3400-\u9fff]/;
      const visible = element => element.getClientRects().length > 0 &&
        getComputedStyle(element).visibility !== 'hidden';
      const found = [];
      for (const element of [root, ...root.querySelectorAll('*')]) {
        if (!visible(element) || element.closest('svg, #menu-language-ja')) continue;
        for (const node of element.childNodes) {
          if (node.nodeType === Node.TEXT_NODE && japanese.test(node.textContent)) {
            found.push({kind:'text', tag:element.tagName, text:node.textContent.trim()});
          }
        }
        for (const attribute of ['aria-label', 'title', 'placeholder']) {
          const value = element.getAttribute(attribute);
          if (value && japanese.test(value)) found.push({kind:attribute, tag:element.tagName, text:value});
        }
      }
      return found;
    }''')


def assert_fits(page, selector, *, allow_right_border_overlap=False):
    result = page.locator(selector).evaluate('''element => {
      const box = element.getBoundingClientRect();
      const buttons = [...element.querySelectorAll('button:not([hidden])')]
        .filter(button => button.getClientRects().length > 0)
        .map(button => {
          const rect = button.getBoundingClientRect();
          return {text:button.textContent, left:rect.left, right:rect.right, top:rect.top, bottom:rect.bottom};
        });
      return {box:{left:box.left,right:box.right,top:box.top,bottom:box.bottom},
        buttons, viewport:{width:innerWidth,height:innerHeight},
        documentWidth:document.documentElement.scrollWidth,
        scrollWidth:element.scrollWidth, clientWidth:element.clientWidth,
        horizontalBorders:(parseFloat(getComputedStyle(element).borderLeftWidth) || 0) +
          (parseFloat(getComputedStyle(element).borderRightWidth) || 0)};
    }''')
    assert result['documentWidth'] <= result['viewport']['width'] + 1, result
    assert result['box']['left'] >= -1 and result['box']['right'] <= result['viewport']['width'] + 1, result
    allowed_border_overlap = result['horizontalBorders'] if allow_right_border_overlap else 0
    assert result['scrollWidth'] <= result['clientWidth'] + allowed_border_overlap + 1, result
    assert all(button['left'] >= -1 and button['right'] <= result['viewport']['width'] + 1
               for button in result['buttons']), result


def open_menu(page):
    if page.locator('#main-menu-items').is_hidden():
        page.locator('#main-menu-toggle').click()


def choose_language(page, language):
    open_menu(page)
    page.locator(f'#menu-language-{language}').click()
    page.wait_for_function('(locale) => document.documentElement.lang === locale', arg=language)
    assert page.evaluate('(key) => localStorage.getItem(key)', LANGUAGE_KEY) == language
    assert page.locator(f'#menu-language-{language}').get_attribute('aria-pressed') == 'true'


def assert_start(page, language):
    page.goto(BASE_URL, wait_until='domcontentloaded')
    page.locator('#app-idle').wait_for(state='visible')
    page.wait_for_function('(locale) => document.documentElement.lang === locale', arg=language)
    assert page.evaluate('document.documentElement.lang') == language
    assert page.title() == 'Heibon Mahjong'
    description = page.locator('meta[name="description"]').get_attribute('content')
    assert description and (bool(JAPANESE.search(description)) is (language == 'ja')), description
    assert page.locator('body').get_attribute('data-game-mode') == 'none'
    if language == 'en':
        assert not visible_japanese(page, '#app-idle')
    else:
        assert JAPANESE.search(page.locator('#app-idle').inner_text())


with sync_playwright() as playwright:
    browser = getattr(playwright, os.environ.get('HEIBON_BROWSER', 'chromium')).launch()
    errors = []

    # English storage may be present before the module starts, but the static
    # Japanese fallback must not expose Japanese copy while the app is blank.
    parsed_base = urlsplit(BASE_URL)
    initial_state = {'cookies': [], 'origins': [{
        'origin': f'{parsed_base.scheme}://{parsed_base.netloc}',
        'localStorage': [{'name': LANGUAGE_KEY, 'value': 'en'}],
    }]}
    context = browser.new_context(locale='en-US', viewport={'width': 390, 'height': 844},
                                  java_script_enabled=False, storage_state=initial_state)
    page = context.new_page()
    page.goto(BASE_URL, wait_until='domcontentloaded')
    visible_fallback = page.locator('body').evaluate('''root => {
      const japanese = /[\\u3040-\\u30ff\\u3400-\\u9fff]/;
      const visible = element => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
      return [root, ...root.querySelectorAll('*')].filter(visible).flatMap(element =>
        [...element.childNodes].filter(node => node.nodeType === Node.TEXT_NODE && japanese.test(node.textContent))
          .map(node => node.textContent.trim()));
    }''')
    assert not visible_fallback, visible_fallback
    assert page.locator('#main-menu-items').is_hidden()
    assert page.locator('#app-idle').is_hidden()
    context.close()

    def new_page(locale, languages=None, saved=None, storage_error=False, width=390):
        context = browser.new_context(locale=locale, viewport={'width': width, 'height': 844},
                                      service_workers='block')
        context.add_init_script('Math.random = () => 0.999999;')
        if languages is not None:
            context.add_init_script("Object.defineProperty(navigator, 'languages', "
                                    f"{{configurable:true, get:() => {json.dumps(languages)}}});")
        if saved is not None:
            context.add_init_script(f'localStorage.setItem({json.dumps(LANGUAGE_KEY)}, {json.dumps(saved)});')
        if storage_error:
            context.add_init_script('''{
              Storage.prototype.getItem = () => { throw new Error('storage unavailable'); };
              Storage.prototype.setItem = () => { throw new Error('storage unavailable'); };
            }''')
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        return context, page

    # The first supported entry in navigator.languages wins; a saved choice wins over both.
    startup_cases = [
        ('ja-JP', None, None, False, 'ja'),
        ('en-US', None, None, False, 'en'),
        ('en-GB', None, None, False, 'en'),
        ('fr-FR', ['fr-FR', 'ja-JP', 'en-US'], None, False, 'ja'),
        ('fr-FR', ['fr-FR', 'en-GB', 'ja-JP'], None, False, 'en'),
        ('fr-FR', None, None, False, 'ja'),
        ('en-US', None, 'ja', False, 'ja'),
        ('ja-JP', None, 'en', False, 'en'),
        ('en-US', None, 'xx', False, 'en'),
        ('en-US', None, None, True, 'en'),
    ]
    for locale, languages, saved, storage_error, expected in startup_cases:
        context, page = new_page(locale, languages, saved, storage_error)
        assert_start(page, expected)
        context.close()

    # English screens, live round trip, and a running CPU match use the built Pages bundle.
    context, page = new_page('en-US', width=320)
    assert_start(page, 'en')
    for width in (320, 390, 1280):
        page.set_viewport_size({'width': width, 'height': 844})
        open_menu(page)
        assert 'English' in page.locator('#menu-language-current').inner_text()
        assert not visible_japanese(page, '#main-menu-items')
        assert_fits(page, '#main-menu-items')
        page.locator('#main-menu-toggle').click()
    page.set_viewport_size({'width': 320, 'height': 844})
    open_menu(page)
    choose_language(page, 'ja')
    assert '日本語' in page.locator('#menu-language-current').inner_text()
    choose_language(page, 'en')
    assert not visible_japanese(page, '#app-idle')
    page.locator('#main-menu-toggle').click()

    for width in (320, 1280):
        page.set_viewport_size({'width': width, 'height': 844})
        for selector, container in [
            ('#online-create-open', '#online-create-dialog'),
            ('#online-join-open', '#online-join-dialog'),
            ('#menu-diagnostics', '#diagnostic-dialog'),
        ]:
            open_menu(page)
            page.locator(selector).click()
            page.locator(container).wait_for(state='visible')
            assert not visible_japanese(page, container), (selector, visible_japanese(page, container))
            assert_fits(page, container)
            close = {'#online-create-dialog': '#online-create-cancel',
                     '#online-join-dialog': '#online-join-close',
                     '#diagnostic-dialog': '#diagnostic-close'}[container]
            page.locator(close).click()

    page.set_viewport_size({'width': 320, 'height': 844})
    open_menu(page)
    page.locator('#new-game').click()
    page.locator('#new-game-dialog').wait_for(state='visible')
    assert not visible_japanese(page, '#new-game-dialog'), visible_japanese(page, '#new-game-dialog')
    assert_fits(page, '#new-game-dialog')
    page.set_viewport_size({'width': 1280, 'height': 844})
    assert_fits(page, '#new-game-dialog')
    page.set_viewport_size({'width': 320, 'height': 844})
    page.locator('input[name="new-game-rules-editor-match-format"][value="tonnan"]').check()
    page.locator('#confirm-new-game').click()
    page.locator('#local-table').wait_for(state='visible')
    assert page.locator('body').get_attribute('data-game-mode') == 'offline'
    assert not visible_japanese(page, '#local-table'), visible_japanese(page, '#local-table')
    assert not visible_japanese(page, '#local-game-controls'), visible_japanese(page, '#local-game-controls')
    assert_fits(page, '#local-game-controls')
    for width in (390, 1280):
        page.set_viewport_size({'width': width, 'height': 844})
        # Transformed side hands can reach both table borders. Bound the
        # internal-width difference to those borders; the table box/buttons
        # still must remain inside the viewport and page.
        assert_fits(page, '#local-table', allow_right_border_overlap=True)
        assert_fits(page, '#local-game-controls')
    page.set_viewport_size({'width': 320, 'height': 844})
    original_rules = page.evaluate("localStorage.getItem('heibon-mahjong-last-rules')")
    original_hand = page.locator('#player-hand li').count()
    selected = page.locator('#player-hand button:enabled').first
    selected.click()
    selected_tile_id = selected.get_attribute('data-tile-id')
    assert selected.get_attribute('aria-pressed') == 'true'
    open_menu(page)
    page.locator('#menu-offline-rules').click()
    page.locator('#online-rules-dialog').wait_for(state='visible')
    assert not visible_japanese(page, '#online-rules-dialog'), visible_japanese(page, '#online-rules-dialog')
    assert_fits(page, '#online-rules-dialog')
    page.set_viewport_size({'width': 1280, 'height': 844})
    assert_fits(page, '#online-rules-dialog')
    page.set_viewport_size({'width': 320, 'height': 844})
    page.locator('#online-rules-close').click()
    choose_language(page, 'ja')
    assert page.locator('#local-table').is_visible()
    assert page.locator('#player-hand li').count() == original_hand
    assert page.locator(f'#player-hand button[data-tile-id="{selected_tile_id}"]').get_attribute('aria-pressed') == 'true'
    assert page.evaluate("localStorage.getItem('heibon-mahjong-last-rules')") == original_rules
    choose_language(page, 'en')
    assert page.locator('#local-table').is_visible()
    assert page.locator('#player-hand li').count() == original_hand
    assert page.locator(f'#player-hand button[data-tile-id="{selected_tile_id}"]').get_attribute('aria-pressed') == 'true'
    assert page.evaluate("localStorage.getItem('heibon-mahjong-last-rules')") == original_rules
    page.reload(wait_until='domcontentloaded')
    page.locator('#app-idle').wait_for(state='visible')
    assert page.evaluate('document.documentElement.lang') == 'en'
    assert page.evaluate('(key) => localStorage.getItem(key)', LANGUAGE_KEY) == 'en'
    assert not errors, errors
    context.close()
    browser.close()
    print('Japanese/English startup precedence, storage failure, live switching, Pages UI, metadata, CPU state, and 320px layout passed.')
