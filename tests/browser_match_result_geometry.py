"""Measure visible text fragments in the shared final-match standings dialog."""
import json


def measure_match_result_standings(page):
    return page.locator('#match-result-dialog').evaluate(r'''dialog => {
      const bounds = element => {
        const {left, right, top, bottom, width, height} = element.getBoundingClientRect();
        return {left, right, top, bottom, width, height};
      };
      const fragments = element => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return [...range.getClientRects()].map(rect => ({
          left:rect.left, right:rect.right, top:rect.top, bottom:rect.bottom,
          width:rect.width, height:rect.height,
        }));
      };
      const intersects = (first, second) =>
        Math.min(first.right, second.right) - Math.max(first.left, second.left) > 0.5 &&
        Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top) > 0.5;
      const rows = [...dialog.querySelectorAll('.match-result-standings li')].map(row => {
        const cells = [
          row.querySelector('.match-result-rank'),
          row.querySelector('.match-result-name'),
          row.querySelector('.match-result-points'),
        ];
        const cellBounds = cells.map(bounds);
        const textRects = cells.map(fragments);
        const rowBounds = bounds(row);
        const textFitsCells = textRects.map((parts, cellIndex) => parts.length > 0 && parts.every(part => {
          const cell = cellBounds[cellIndex];
          return part.left >= cell.left - 0.5 && part.right <= cell.right + 0.5 &&
            part.top >= cell.top - 0.5 && part.bottom <= cell.bottom + 0.5;
        }));
        const allTextRects = textRects.flat();
        const textFitsRow = allTextRects.length > 0 && allTextRects.every(part =>
          part.left >= rowBounds.left - 0.5 && part.right <= rowBounds.right + 0.5 &&
          part.top >= rowBounds.top - 0.5 && part.bottom <= rowBounds.bottom + 0.5);
        const overlaps = [];
        for (let firstCell = 0; firstCell < textRects.length; firstCell++) {
          for (let secondCell = firstCell + 1; secondCell < textRects.length; secondCell++) {
            for (const first of textRects[firstCell]) {
              for (const second of textRects[secondCell]) {
                if (intersects(first, second)) overlaps.push({firstCell, secondCell, first, second});
              }
            }
          }
        }
        return {
          text:cells.map(cell => cell.textContent),
          rowBounds,
          gridTemplateColumns:getComputedStyle(row).gridTemplateColumns,
          cellBounds,
          textRects,
          rankFitsColumn:textFitsCells[0],
          textFitsCells,
          textFitsRow,
          noTextOverlap:overlaps.length === 0,
          overlaps,
          rowScrollWidth:row.scrollWidth,
          rowClientWidth:row.clientWidth,
        };
      });
      return {
        viewportWidth:innerWidth,
        documentWidth:document.documentElement.scrollWidth,
        dialogBounds:bounds(dialog),
        dialogScrollWidth:dialog.scrollWidth,
        dialogClientWidth:dialog.clientWidth,
        rows,
      };
    }''')


def assert_match_result_standings_unoverlapped(layout):
    failures = []
    if len(layout['rows']) != 4:
        failures.append(f"expected four standings rows, got {len(layout['rows'])}")
    if layout['documentWidth'] > layout['viewportWidth'] + 1:
        failures.append('document has horizontal overflow')
    if layout['dialogScrollWidth'] > layout['dialogClientWidth'] + 1:
        failures.append('dialog has horizontal overflow')
    for index, row in enumerate(layout['rows'], start=1):
        if not row['rankFitsColumn']:
            failures.append(f'row {index} rank text exceeds its grid column')
        if not all(row['textFitsCells']):
            failures.append(f'row {index} text exceeds its own cell')
        if not row['textFitsRow']:
            failures.append(f'row {index} text exceeds the row bounds')
        if not row['noTextOverlap']:
            failures.append(f'row {index} text fragments overlap')
        if row['rowScrollWidth'] > row['rowClientWidth'] + 1:
            failures.append(f'row {index} has horizontal overflow')
    assert not failures, f'{"; ".join(failures)}: {json.dumps(layout, ensure_ascii=False)}'
