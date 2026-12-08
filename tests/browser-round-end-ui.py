"""Round-end summary, CPU hand reveal, and narrow-table geometry regression."""
import json
import os
import pathlib
import re
import shutil
from playwright.sync_api import TimeoutError as PlaywrightTimeoutError, sync_playwright
from browser_result_reopen_diagnostics import ResultReopenTrace, observe, save_report
from browser_score_labels import score_summary_label
from browser_match_result_geometry import measure_match_result_standings, assert_match_result_standings_unoverlapped

OUT = pathlib.Path(os.environ.get('HEIBON_SCREENSHOTS', '/tmp/heibon-round-end-ui'))
OUT.mkdir(parents=True, exist_ok=True)
ENGINE = os.environ.get('HEIBON_BROWSER', 'chromium')
WIDTHS = [(320, 568), (355, 700), (375, 667), (390, 844), (430, 932), (1280, 800)]
if ENGINE == 'webkit':
    WIDTHS += [(320, 480), (375, 547)]
if os.environ.get('HEIBON_DIAGNOSTIC_ROUND_END_VIEWPORT'):
    assert ENGINE == 'webkit' and os.environ['HEIBON_DIAGNOSTIC_ROUND_END_VIEWPORT'] == '320x480'
    WIDTHS = [(320, 480)]
SUMMARY_YAKU_NAMES = {
    'menzen-tsumo': '門前清自摸和',
    'yakuhai-white': '役牌：白',
    'yakuhai-green': '役牌：發',
    'yakuhai-red': '役牌：中',
    'yakuhai-seat-wind': '役牌：自風',
    'yakuhai-round-wind': '役牌：場風',
    'double-riichi': 'ダブル立直',
    'tanyao': '断么九',
    'riichi': '立直', 'ippatsu': '一発', 'pinfu': '平和', 'iipeikou': '一盃口',
    'chiitoitsu': '七対子', 'toitoi': '対々和', 'rinshan': '嶺上開花', 'chankan': '槍槓',
    'sankantsu': '三槓子', 'suukantsu': '四槓子', 'kokushi-musou': '国士無双',
}
DETAIL_YAKU_NAMES = {
    'menzen-tsumo': '門前清自摸和', 'yakuhai-white': '役牌：白', 'yakuhai-green': '役牌：發',
    'yakuhai-red': '役牌：中', 'yakuhai-seat-wind': '役牌：自風', 'yakuhai-round-wind': '役牌：場風',
    'double-riichi': 'ダブル立直', 'tanyao': '断么九', 'riichi': '立直', 'ippatsu': '一発',
    'pinfu': '平和', 'iipeikou': '一盃口', 'chiitoitsu': '七対子', 'toitoi': '対々和',
    'rinshan': '嶺上開花', 'chankan': '槍槓', 'sankantsu': '三槓子', 'suukantsu': '四槓子',
    'kokushi-musou': '国士無双',
}

with sync_playwright() as p:
    browser_type = getattr(p, ENGINE)
    launch_options = {}
    if ENGINE == 'chromium':
        launch_options['executable_path'] = os.environ.get('HEIBON_CHROMIUM') or shutil.which('chromium')
        launch_options['args'] = ['--no-sandbox']
    browser = browser_type.launch(**launch_options)
    reports = []
    for width, height in WIDTHS:
        mobile = ENGINE == 'webkit' and width < 500
        page = browser.new_page(locale='ja-JP', viewport={'width': width, 'height': height},
                                device_scale_factor=2 if mobile else 1,
                                is_mobile=mobile, has_touch=mobile)
        errors = []
        console_errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('console', lambda message: console_errors.append(message.text) if message.type == 'error' else None)

        def expose_app(route):
            response = route.fetch()
            source = response.text() + '\nwindow.roundEndTest = { controller, render, resultDialog };\n'
            route.fulfill(response=response, body=source)

        page.route('**/src/main.ts', expose_app)
        page.goto('http://127.0.0.1:4173/heibon-mahjong/')
        page.evaluate("import('/heibon-mahjong/src/main.ts').then(app => { app.controller.random = () => .999999; app.controller.newGame(); })")
        page.wait_for_selector('#player-hand svg')
        page.wait_for_function('typeof window.roundEndTest === "object"')
        page.evaluate('''async () => {
          const [matches, ron, tsumo, fixed, ronFixture, cpu, red, wall, tsumoFixture, tileSvg, tileModel, kyuushu, specialDraws] = await Promise.all([
            import('/heibon-mahjong/src/game/match.ts'),
            import('/heibon-mahjong/src/game/ron.ts'),
            import('/heibon-mahjong/src/game/tsumo.ts'),
            import('/heibon-mahjong/tests/match-fixture.ts'),
            import('/heibon-mahjong/tests/ron-fixture.ts'),
            import('/heibon-mahjong/tests/cpu-tsumo-fixture.ts'),
            import('/heibon-mahjong/tests/cpu-reveal-fixture.ts'),
            import('/heibon-mahjong/src/game/wall.ts'),
            import('/heibon-mahjong/tests/tsumo-fixture.ts'),
            import('/heibon-mahjong/src/rendering/tile-svg.ts'),
            import('/heibon-mahjong/src/model/tile.ts'),
            import('/heibon-mahjong/tests/step13-10-fixture.ts'),
            import('/heibon-mahjong/src/game/special-draws.ts'),
          ]);
          const roundTest = window.roundEndTest;
          const { controller, render } = roundTest;
          const cpuRon = (discarder, winners) => {
            const win = ronFixture.ronGame(discarder, winners);
            if (win.winResult?.winMethod !== 'ron') throw new Error('CPU ron fixture did not resolve');
            const pre = { ...win, phase: 'awaiting-ron', winResult: null,
              ronWindow: { kind: 'discard', discarderId: win.winResult.discarderId, tileId: win.winResult.winningTileId } };
            return { pre, win };
          };
          const make = name => {
            if (name === 'human-tsumo') {
              const pre = tsumoFixture.tsumoGame();
              return { pre, win: tsumo.declareTsumo(pre, 0) };
            }
            if (name === 'yakuman-tsumo') {
              const pre = tsumoFixture.tsumoGame(['19m', '19p', '19s', '12345677z'], false, undefined, 'man-9');
              return { pre, win: tsumo.declareTsumo(pre, 0) };
            }
            if (name === 'haneman-tsumo') {
              const game = tsumoFixture.tsumoGame(['555m', '456p', '567s', '234s', '22p'], false, [], 'man-4');
              const declaration = game.players[0].river.at(-1);
              if (!declaration) throw new Error('Missing riichi declaration discard');
              const pre = { ...game, players: game.players.map(player => player.id === 0
                ? { ...player, riichi: { declarationTileId: declaration.id } } : player) };
              return { pre, win: tsumo.declareTsumo(pre, 0) };
            }
            if (name === 'yakuman-ron') {
              const kokushi = [['1m','9m','1p','9p','1s','9s','1z','2z','3z','4z','5z','6z','7z']];
              const win = ronFixture.ronGame(0, [1], kokushi, 'man-1', false);
              if (win.winResult?.winMethod !== 'ron') throw new Error('Yakuman ron fixture did not resolve');
              const pre = { ...win, phase: 'awaiting-ron', winResult: null,
                ronWindow: { kind: 'discard', discarderId: win.winResult.discarderId, tileId: win.winResult.winningTileId } };
              return { pre, win };
            }
            if (name === 'ura-tsumo') {
              const pre = tsumoFixture.tsumoGame();
              const deadWall = [...pre.deadWall];
              const source = pre.players.find(player => player.id !== 0 && player.hand.some(tile => tileModel.tileKindKey(tile.tile) === 'man-1'));
              if (!source) throw new Error('Missing fixed ura indicator');
              const sourceHand = [...source.hand];
              const uraIndex = sourceHand.findIndex(tile => tileModel.tileKindKey(tile.tile) === 'man-1');
              [deadWall[5], sourceHand[uraIndex]] = [sourceHand[uraIndex], deadWall[5]];
              const declaration = pre.players[0].river.at(-1);
              if (!declaration) throw new Error('Missing riichi declaration discard');
              const riichi = { ...pre, deadWall, players: pre.players.map(player => player.id === 0
                ? { ...player, riichi: { declarationTileId: declaration.id } }
                : player.id === source.id ? { ...player, hand: sourceHand } : player) };
              return { pre, win: tsumo.declareTsumo(riichi, 0) };
            }
            if (name === 'pairs-ron') {
              const pre = ronFixture.ronGame(1, [0], [['11z','66s','11m','22p','99m','44s','5m']], 'man-5');
              return { pre, win: ron.declareRon(pre, 0) };
            }
            if (name === 'human-ron') {
              const pre = window.roundEndModules.ronGame(1, [0]);
              return { pre, win: ron.declareRon(pre, 0) };
            }
            if (/^cpu[123]-tsumo$/.test(name)) {
              const id = Number(name[3]);
              const pre = cpu.cpuTsumoGame(id);
              return { pre, win: tsumo.declareTsumo(pre, id) };
            }
            if (/^cpu[123]-ron$/.test(name)) {
              const id = Number(name[3]);
              return cpuRon((id + 3) % 4, [id]);
            }
            if (name === 'double-cpu-ron') {
              return cpuRon(0, [1, 2]);
            }
            if (name === 'triple-cpu-ron') {
              return cpuRon(0, [1, 2, 3]);
            }
            if (name === 'double-mixed-ron') {
              const pre = window.roundEndModules.ronGame(1, [0, 2]);
              return { pre, win: ron.declareRon(pre, 0) };
            }
            if (name === 'triple-mixed-ron') {
              const pre = window.roundEndModules.ronGame(3, [0, 1, 2]);
              return { pre, win: ron.declareRon(pre, 0) };
            }
            if (name === 'adjusted-cpu1-ron') {
              return { ...cpuRon(0, [1]), adjustment: { honba: 2, depositSticks: 3, points: [25000,24000,25000,23000] } };
            }
            if (/^cpu-meld-[0-4]$/.test(name)) {
              const meldCount = Number(name.at(-1));
              const id = [1, 2, 3, 1, 2][meldCount];
              const win = red.cpuTsumoWithMelds(id, meldCount);
              return { pre: { ...win, phase: 'awaiting-discard', winResult: null }, win, meldCount };
            }
            const shortRivers = game => ({ ...game, players: game.players.map(player => ({ ...player, river: [] })) });
            if (name === 'draw') return { pre: null, win: shortRivers(fixed.fixedRound(0, [0, 2])) };
            const drawReady = {
              'draw-0': [], 'draw-1': [3], 'draw-2': [0, 2], 'draw-3': [1, 2, 3], 'draw-4': [0, 1, 2, 3],
              'draw-self': [0], 'draw-cpu1': [1], 'draw-cpu2': [2], 'draw-cpu3': [3], 'draw-cpu-only': [1, 2, 3],
            };
            if (Object.hasOwn(drawReady, name)) {
              const game = fixed.fixedRound(0, drawReady[name]);
              return { pre: null, win: { ...game, players: game.players.map(player => ({ ...player, river: player.river.slice(0, 18) })) } };
            }
            if (name === 'four-kans') return { pre: null, win: { ...shortRivers(fixed.fixedRound(0, [0, 2])), abortiveDraw: 'four-kans', kanCount: 4 } };
            if (name === 'kyuushu') {
              const pre = kyuushu.childKyuushuGame();
              return { pre: null, win: specialDraws.declareKyuushuKyuuhai(pre, pre.turnPlayerId) };
            }
            if (name === 'match-end') return { pre: null, win: shortRivers(fixed.fixedRound(0, [2])), matchEnd: true };
            throw new Error(`Unknown round-end scenario ${name}`);
          };
          const fullBoard = game => {
            const winner = game.winResult?.winMethod === 'ron' ? null
              : game.winResult?.winMethod === 'tsumo' ? game.winResult.winnerId
              : game.players.find(player => player.id !== 0 && player.drawnTile)?.id;
            if (winner === null || winner === undefined || game.players[winner].control !== 'cpu') return game;
            const target = game.players[winner];
            const used = new Set([
              ...target.hand, ...(target.drawnTile ? [target.drawnTile] : []),
              ...(target.melds ?? []).flatMap(meld => meld.tiles),
              ...game.players[0].hand, ...(game.players[0].drawnTile ? [game.players[0].drawnTile] : []),
              ...game.deadWall,
            ].map(tile => tile.id));
            const available = wall.createWall().filter(tile => !used.has(tile.id));
            const players = game.players.map(player => {
              const river = available.splice(0, 18);
              if (player.id === winner || player.id === 0) return { ...player, river };
              return { ...player, hand: available.splice(0, 10), drawnTile: null, drawnTileSource: null, melds: [], river };
            });
            return { ...game, players, liveWall: available };
          };
          const installPlaying = (game, fill = false) => {
            game = fill ? fullBoard(game) : game;
            controller.match = { ...controller.match, game, roundNumber: 1, dealerId: game.dealerId,
              honba: 0, status: 'playing', lastSettlement: null, depositSticks: 0, points: [25000,25000,25000,25000] };
            render();
            return game;
          };
          const finish = (game, matchEnd = false, fill = false, adjustment = null) => {
            game = fill ? fullBoard(game) : game;
            let match = matches.startMatch(game);
            if (adjustment) match = matches.settleRound({ ...match, status: 'playing', lastSettlement: null, ...adjustment });
            if (matchEnd) match = matches.settleRound({ ...match, status: 'playing', lastSettlement: null,
              roundNumber: 4, dealerId: game.dealerId });
            controller.match = match;
            const snapshot = JSON.stringify(game);
            render();
            if (JSON.stringify(game) !== snapshot) throw new Error('Rendering mutated GameState');
            const result = game.winResult?.winMethod === 'ron' ? game.winResult.winners
              : game.winResult ? [game.winResult] : [];
            return {
              status: match.status, reason: match.lastSettlement?.reason ?? null,
              winners: result.map(entry => ({ winnerId: entry.winnerId, winMethod: entry.winMethod,
                discarderId: entry.winMethod === 'ron' ? entry.discarderId : null,
                yaku: entry.candidate.yaku.map(yaku => yaku.id),
                yakuDetails: entry.candidate.yaku.map(yaku => ({ id: yaku.id, yakuman: yaku.yakuman })),
                doraHan: entry.doraHan, uraDoraHan: entry.uraDoraHan, redDoraHan: entry.redDoraHan,
                doraCounts: { normal: entry.doraCount, ura: entry.uraDoraCount, red: entry.redDoraCount },
                totalHanIncludingDora: entry.totalHanIncludingDora, fu: entry.fu, yakumanCount: entry.yakumanCount,
                scoreTier: entry.scoreTier, totalPoints: entry.totalPoints,
                winningTileId: entry.winningTileId })),
              settlement: match.lastSettlement ? { honba: match.lastSettlement.honba,
                depositPoints: match.lastSettlement.deposits?.points ?? 0,
                paymentPoints: match.lastSettlement.payments.reduce((sum,payment) => sum + payment.points, 0) } : null,
              tenpai: match.lastSettlement?.tenpai ?? null,
              players: game.players.map(player => ({ id: player.id, control: player.control,
                handIds: player.hand.map(tile => tile.id), drawnId: player.drawnTile?.id ?? null,
                handCount: player.hand.length + Number(player.drawnTile !== null), meldCount: player.melds?.length ?? 0,
                handLabels: [...player.hand].sort((a,b) => {
                  const order = tile => tile.tile.category === 'suited'
                    ? ['man','pin','sou'].indexOf(tile.tile.suit)*9+tile.tile.rank-1
                    : 27+['east','south','west','north','white','green','red'].indexOf(tile.tile.honor);
                  return order(a)-order(b) || a.id.localeCompare(b.id);
                }).map(tile => tileSvg.tileLabel(tile.tile)) })),
              meldCount: game.players.find(player => player.id === result[0]?.winnerId)?.melds?.length ?? 0,
            };
          };
          const report = (game, status = controller.match.status) => {
            const result = game.winResult?.winMethod === 'ron' ? game.winResult.winners
              : game.winResult ? [game.winResult] : [];
            return { status, winnerIds: result.map(entry => entry.winnerId),
              phase: game.phase, gameId: game.players[0].hand[0]?.id,
              players: game.players.map(player => ({id:player.id,control:player.control,
                handIds:player.hand.map(tile=>tile.id),drawnId:player.drawnTile?.id??null,
                handCount:player.hand.length+Number(player.drawnTile!==null)})) };
          };
          roundTest.modules = { ...matches, ...ron, ...tsumo, ...fixed, ...ronFixture, ...cpu, ...red, ...wall, ...tsumoFixture };
          window.roundEndModules = { ...fixed, ...ronFixture, ...cpu, ...ron, ...tsumo, ...red, ...tsumoFixture };
          roundTest.prepare = (name, mode = 'finish', fill = false, matchEnd = false) => {
            const scenario = make(name);
            if (mode === 'pre') {
              let game = scenario.pre;
              if (!game && scenario.win?.phase === 'wall-exhausted') {
                game = installPlaying(scenario.win);
                return { ...report(game, 'playing'), tenpai: controller.match.lastSettlement?.tenpai ?? null };
              }
              if (!game) throw new Error(`No pre-win state for ${name}`);
              game = fill ? fullBoard(game) : game;
              installPlaying(game);
              return { ...report(game, 'playing'), meldCount: scenario.meldCount ?? 0 };
            }
            return finish(scenario.win, matchEnd || scenario.matchEnd === true, fill, scenario.adjustment ?? null);
          };
          roundTest.renderFullGeometry = (name, mode = 'pre') => roundTest.prepare(name, mode, true);
        }''')

        initial = page.evaluate('''() => {
          const game = window.roundEndTest.controller.game;
          const html = document.querySelector('main').innerHTML;
          return { hidden: game.players.slice(1).flatMap(player => [...player.hand, ...(player.drawnTile ? [player.drawnTile] : [])]
            .map(tile => ({id: tile.id, exposed: html.includes(tile.id)}))),
            faces: document.querySelectorAll('.concealed-hand .tile-svg').length };
        }''')
        assert initial['faces'] == 0 and all(not tile['exposed'] for tile in initial['hidden']), initial

        # Each CPU seat and all 0–4 meld counts are measured against a full,
        # unique 18-tile-per-river board at every requested viewport.
        meld_cases = []
        for meld_count in range(5):
            scenario = f'cpu-meld-{meld_count}'
            meta_pre = page.evaluate('(name) => window.roundEndTest.renderFullGeometry(name, "pre")', scenario)
            assert meta_pre['status'] == 'playing' and meta_pre['winnerIds'] == [], (width, scenario, meta_pre)
            assert page.locator('#round-result-summary').is_hidden() and page.locator('#round-result-actions').is_hidden()
            pre_html = page.locator('main').inner_html()
            for player in meta_pre['players'][1:]:
                seat = page.locator(f'.concealed-hand[data-player-id="{player["id"]}"]')
                assert seat.locator('.tile-back').count() == player['handCount'] and seat.locator('svg').count() == 0, (width, scenario, player)
                for tile_id in player['handIds'] + ([player['drawnId']] if player['drawnId'] else []):
                    assert tile_id not in pre_html, (width, scenario, player['id'], tile_id)
            meta = page.evaluate('(name) => window.roundEndTest.renderFullGeometry(name, "finish")', scenario)
            assert meta['status'] == 'round-ended' and len(meta['winners']) == 1, (width, scenario, meta)
            winner = meta['winners'][0]['winnerId']
            assert meta['meldCount'] == meld_count, (width, scenario, meta)
            assert page.locator(f'.concealed-hand[data-player-id="{winner}"] .revealed-tile').count() == meta['players'][winner]['handCount'], (width, scenario)
            assert page.locator(f'.concealed-hand[data-player-id="{winner}"] .revealed-tile svg[aria-label^="赤"]').count() == 1, (width, scenario)
            geometry = page.evaluate('''winner => {
              const rect = e => { const r=e.getBoundingClientRect(); return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}; };
              const overlaps = (a,b) => Math.min(a.right,b.right)>Math.max(a.left,b.left)+.05 && Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+.05;
              const table=rect(document.querySelector('.table'));
              const faces=[...document.querySelectorAll('.table .concealed-hand .revealed-tile')];
              const rivers=[...document.querySelectorAll('.table .river .river-tile .tile-svg')];
              const handTiles=[...document.querySelectorAll('#player-hand svg,.table .concealed-hand .tile-back,.table .concealed-hand .revealed-tile')];
              const meldTiles=[...document.querySelectorAll('.table .open-meld svg,.table .concealed-kan-back')];
              const center=rect(document.querySelector('#local-table .center-info'));
              const violations=[];
              for(const face of faces){
                const r=rect(face);
                if(r.left<table.left-.5||r.right>table.right+.5||r.top<table.top-.5||r.bottom>table.bottom+.5) violations.push({kind:'outside-table',seat:face.closest('.concealed-hand').dataset.playerId,rect:r});
                for(const river of rivers) if(overlaps(r,rect(river))) violations.push({kind:'river',seat:face.closest('.concealed-hand').dataset.playerId,rect:r,other:rect(river)});
                for(const other of handTiles) if(other!==face && !face.contains(other) && !other.contains(face) && overlaps(r,rect(other))) violations.push({kind:'hand',seat:face.closest('.concealed-hand').dataset.playerId,rect:r,other:rect(other)});
                for(const meld of meldTiles) if(overlaps(r,rect(meld))) violations.push({kind:'meld',seat:face.closest('.concealed-hand').dataset.playerId,rect:r,other:rect(meld)});
                if(overlaps(r,center)) violations.push({kind:'center',seat:face.closest('.concealed-hand').dataset.playerId,rect:r,other:center});
              }
              const winnerFaces=faces.filter(face=>face.closest('.concealed-hand').dataset.playerId===String(winner));
              // Compare untransformed CSS dimensions. getBoundingClientRect()
              // includes the 90/270 degree rotations on the side seats.
              const dimensions=e=>{const style=getComputedStyle(e);return {width:parseFloat(style.width),height:parseFloat(style.height)};};
              const referenceBack=document.querySelector('.table .concealed-hand .tile-back');
              const referenceSize=referenceBack?dimensions(referenceBack):null;
              const sizeDeltas=winnerFaces.map(face=>{const size=dimensions(face),b=referenceSize;return b?Math.max(Math.abs(size.width-b.width),Math.abs(size.height-b.height)):Infinity;});
              const privacy=[1,2,3].filter(id=>id!==winner).every(id=>[...document.querySelectorAll(`.concealed-hand[data-player-id="${id}"] .tile-back`)].length>0 && !document.querySelector(`.concealed-hand[data-player-id="${id}"] svg`));
              return {square:Math.abs(table.width-table.height)<.5,noHorizontalScroll:document.documentElement.scrollWidth<=innerWidth,
                tileSizeMatchesBack:sizeDeltas.every(delta=>delta<.2),maxSizeDelta:Math.max(0,...sizeDeltas),
                winnersOnly:privacy,violations,publicCount:winnerFaces.length,
                rivers:[...document.querySelectorAll('.table .river')].map(river=>river.children.length)};
            }''', winner)
            assert geometry['square'] and geometry['noHorizontalScroll'] and geometry['tileSizeMatchesBack'] and geometry['winnersOnly'], (width, scenario, geometry)
            assert not geometry['violations'], (width, scenario, geometry)
            assert geometry['rivers'] == [18,18,18,18], (width, scenario, geometry)
            win_html = page.locator('main').inner_html()
            for player in meta['players'][1:]:
                if player['id'] != winner:
                    for tile_id in player['handIds'] + ([player['drawnId']] if player['drawnId'] else []):
                        assert tile_id not in win_html, (width, scenario, player['id'], tile_id)
            meld_cases.append({'meldCount': meld_count, 'winner': winner, 'publicTiles': geometry['publicCount'],
                'maxTileSizeDelta': round(geometry['maxSizeDelta'], 3), 'overlaps': 0})

        # Result variants verify dynamic yaku totals, no automatic dialog,
        # repeatable table/detail toggling, flow labels, and match-end actions.
        variants = ['human-tsumo','human-ron','pairs-ron','yakuman-tsumo','yakuman-ron','haneman-tsumo','ura-tsumo','cpu1-tsumo','cpu2-tsumo','cpu3-tsumo',
            'cpu1-ron','cpu2-ron','cpu3-ron','double-cpu-ron','triple-cpu-ron',
            'double-mixed-ron','triple-mixed-ron','adjusted-cpu1-ron','draw','draw-0','draw-1','draw-2','draw-3','draw-4',
            'draw-self','draw-cpu1','draw-cpu2','draw-cpu3','draw-cpu-only','four-kans','kyuushu']
        variant_reports = []
        for scenario in variants:
            if scenario.startswith('draw-') or scenario in ('four-kans', 'kyuushu'):
                pre = page.evaluate('(name) => window.roundEndTest.prepare(name, "pre")', scenario)
                assert pre['status'] == 'playing' and pre['tenpai'] is None, (width, scenario, pre)
                assert page.locator('#round-result-summary').is_hidden() and page.locator('#match-result').is_hidden(), (width, scenario, 'unconfirmed result visible')
                pre_html = page.locator('main').inner_html()
                for player in pre['players'][1:]:
                    seat = page.locator(f'.concealed-hand[data-player-id="{player["id"]}"]')
                    assert seat.locator('.tile-back').count() == player['handCount'] and seat.locator('svg').count() == 0, (width, scenario, player)
                    for tile_id in player['handIds'] + ([player['drawnId']] if player['drawnId'] else []):
                        assert tile_id not in pre_html, (width, scenario, player['id'], 'pre-settlement private ID leaked')
            try:
                meta = page.evaluate('(name) => window.roundEndTest.prepare(name)', scenario)
            except Exception as error:
                raise RuntimeError(f'{width}px result scenario failed before assertions: {scenario}') from error
            orientation = page.evaluate('''() => {
              const faces=[...document.querySelectorAll('.table .seat .revealed-tile, .table #player-hand .revealed-tile')];
              const backs=[...document.querySelectorAll('.table .seat .tile-back')];
              const ownTiles=[...document.querySelectorAll('.table .seat-bottom #player-hand .tile-choice')];
              const badFaces=faces.filter(tile => getComputedStyle(tile).rotate !==
                (tile.closest('.seat-top') ? '180deg' : 'none'));
              const badBacks=backs.filter(tile => getComputedStyle(tile).rotate !== 'none');
              const badOwnTiles=ownTiles.filter(tile=>getComputedStyle(tile).rotate!=='none');
              const badContainers=[...document.querySelectorAll('.table .seat,.table .concealed-hand')]
                .filter(node => getComputedStyle(node).rotate !== 'none');
              const topHands=[...document.querySelectorAll('.table .seat-top .concealed-hand')]
                .filter(hand => hand.querySelector('.revealed-tile'));
              const reference=document.querySelector('.table .seat .tile-back') ?? document.querySelector('.table .river-tile .tile-svg');
              const dimensions=e=>{const s=getComputedStyle(e);return [parseFloat(s.width),parseFloat(s.height)];};
              const referenceSize=reference?dimensions(reference):null;
              const topMetrics=topHands.map(hand=>{
                const tiles=[...hand.querySelectorAll(':scope > .revealed-tile')];
                const sizeDeltas=tiles.map(tile=>referenceSize
                  ? Math.max(...dimensions(tile).map((value,index)=>Math.abs(value-referenceSize[index]))) : Infinity);
                const rects=tiles.map(tile=>tile.getBoundingClientRect());
                const gaps=rects.slice(1).map((rect,index)=>({actual:rect.left-rects[index].right,
                  expected:(parseFloat(getComputedStyle(hand).columnGap)||parseFloat(getComputedStyle(hand).gap)||0)+
                    (parseFloat(getComputedStyle(tiles[index+1]).marginLeft)||0)}));
                return {seat:hand.dataset.playerId,count:tiles.length,sizeDeltas,
                  gaps,order:tiles.map(tile=>tile.querySelector('svg')?.getAttribute('aria-label'))};
              });
              const unrotatedMelds=[...document.querySelectorAll('.table .open-meld,.table .open-meld .tile-svg')]
                .every(node=>getComputedStyle(node).rotate==='none');
              const unrotatedRivers=[...document.querySelectorAll('.table .river .river-tile .tile-svg')]
                .every(node=>getComputedStyle(node).rotate==='none');
              return {badFaces:badFaces.length,badBacks:badBacks.length,badOwnTiles:badOwnTiles.length,badContainers:badContainers.length,
                topMetrics,unrotatedMelds,unrotatedRivers};
            }''')
            assert orientation['badFaces'] == orientation['badBacks'] == orientation['badOwnTiles'] == orientation['badContainers'] == 0, (width, scenario, orientation)
            assert orientation['unrotatedMelds'] and orientation['unrotatedRivers'], (width, scenario, orientation)
            for hand in orientation['topMetrics']:
                assert max(hand['sizeDeltas'], default=0) < .2, (width, scenario, hand)
                assert all(abs(pair['actual']-pair['expected']) < .2 for pair in hand['gaps']), (width, scenario, hand)
                assert all(pair['actual'] >= .9 for pair in hand['gaps']), (width, scenario, hand)
                if scenario.startswith('draw') and int(hand['seat']) == 2:
                    assert hand['order'] == list(reversed(meta['players'][2]['handLabels'])), (width, scenario, hand, meta['players'][2]['handLabels'])
            assert not page.locator('#result-dialog').is_visible(), (width, scenario, 'result auto-opened')
            order_report = page.evaluate('''({diagnose}) => {
              const game = window.roundEndTest.controller.game;
              const wins = game.winResult?.winMethod === 'ron' ? game.winResult.winners : game.winResult ? [game.winResult] : [];
              const key = tile => tile.category === 'suited' ? ['man','pin','sou'].indexOf(tile.suit)*9+tile.rank-1
                : 27+['east','south','west','north','white','green','red'].indexOf(tile.honor);
              // flex-direction describes local layout, whereas DOMRects are in viewport
              // coordinates. Transform the local advance vector through every ancestor.
              const geometry = hand => {
                const direction = getComputedStyle(hand).flexDirection;
                let axis = direction.startsWith('column') ? {x:0,y:1} : {x:1,y:0};
                if (direction.endsWith('reverse')) axis = {x:-axis.x,y:-axis.y};
                const transforms = [];
                for (let node = hand; node; node = node.parentElement) {
                  const style = getComputedStyle(node);
                  const matrix = style.transform === 'none' ? new DOMMatrix() : new DOMMatrix(style.transform);
                  axis = {x:matrix.a*axis.x+matrix.c*axis.y, y:matrix.b*axis.x+matrix.d*axis.y};
                  if (style.scale !== 'none') {
                    const scale = style.scale.split(' ').map(Number);
                    axis = {x:axis.x*scale[0], y:axis.y*(scale[1] ?? scale[0])};
                  }
                  if (style.rotate !== 'none') {
                    const matrix = new DOMMatrix().rotate(parseFloat(style.rotate));
                    axis = {x:matrix.a*axis.x+matrix.c*axis.y, y:matrix.b*axis.x+matrix.d*axis.y};
                  }
                  if (style.transform !== 'none' || style.rotate !== 'none' || style.scale !== 'none') {
                    transforms.push({node:node.id || node.className, transform:style.transform, rotate:style.rotate, scale:style.scale});
                  }
                }
                const length = Math.hypot(axis.x,axis.y);
                axis = {x:axis.x/length,y:axis.y/length};
                // Current table CSS uses quarter turns. Bounding rectangles are exact
                // along these axes; reject unsupported geometry instead of guessing.
                const quarterTurn = Math.min(Math.abs(axis.x),Math.abs(axis.y)) < 0.0001;
                const boxes = [...hand.children].map(node => {
                  const r = node.getBoundingClientRect();
                  return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};
                });
                const projected = boxes.map(r => {
                  const advance = [r.left*axis.x+r.top*axis.y,r.right*axis.x+r.bottom*axis.y];
                  return {start:Math.min(...advance),end:Math.max(...advance),
                    cross:-(r.left+r.right)/2*axis.y+(r.top+r.bottom)/2*axis.x};
                });
                const gaps = projected.slice(1).map((r,i) => r.start-projected[i].end);
                const aligned = projected.every(r => Math.abs(r.cross-projected[0].cross) <= 0.2);
                const ordered = projected.every((r,i) => !i || r.start > projected[i-1].start+0.1);
                return {valid:quarterTurn && boxes.every(r => r.width>0 && r.height>0) && aligned && ordered && gaps.every(gap => gap>=-0.1),
                  direction,axis,transforms,boxes,gaps,aligned,ordered,quarterTurn,
                  legacyMonotonic:boxes.every((r,i) => !i || (direction==='column'
                    ? r.top>=boxes[i-1].bottom-0.1 : r.left>=boxes[i-1].right-0.1))};
              };
              return wins.map(win => {
                const player = game.players[win.winnerId];
                const winning = win.winMethod === 'ron' ? game.winResult.winningTile : player.drawnTile;
                const expected = [...player.hand, winning].sort((a,b) => key(a.tile)-key(b.tile) || a.id.localeCompare(b.id));
                const selector = win.winnerId === 0 ? '#player-hand' : `.concealed-hand[data-player-id="${win.winnerId}"]`;
                const hand = document.querySelector(selector);
                const nodes = [...hand.children];
                const measured = geometry(hand);
                let negativeControls = null;
                if (diagnose) {
                  const original = nodes.slice(0,2).map(node => node.style.cssText);
                  try {
                    nodes[1].style.transform = 'translateX(-50%)';
                    const overlapRejected = !geometry(hand).valid;
                    nodes[1].style.cssText = original[1];
                    nodes[0].style.order = '1';
                    negativeControls = {overlapRejected,reorderRejected:!geometry(hand).valid};
                  } finally {
                    nodes.slice(0,2).forEach((node,i) => { node.style.cssText = original[i]; });
                  }
                }
                const label = tile => tile.category === 'honor' ? ({east:'東',south:'南',west:'西',north:'北',white:'白',green:'發',red:'中'})[tile.honor]
                  : `${tile.isRed?'赤':''}${tile.rank}${({man:'萬',pin:'筒',sou:'索'})[tile.suit]}`;
                const expectedDetail = expected.map(tile => label(tile.tile));
                const expectedTable = [...expectedDetail];
                if (win.winMethod === 'ron' && win.winnerId === 2) expectedTable.reverse();
                return {id:win.winnerId, expectedDetail, expectedTable,
                  actual:nodes.map(node => node.querySelector('svg').getAttribute('aria-label')),
                  geometry:measured,negativeControls,
                  winningCount:nodes.filter(node => node.classList.contains('winning-tile')).length};
              });
            }''', {'diagnose': width == 320 and height == 568 and scenario == 'yakuman-ron'})
            for hand_order in order_report:
                if hand_order['negativeControls'] is not None:
                    print('::notice title=Issue 53 hand geometry::' + json.dumps({'browser': ENGINE, 'width': width,
                        'scenario': scenario, **hand_order}), flush=True)
                assert hand_order['actual'] == hand_order['expectedTable'], (width, scenario, hand_order)
                assert hand_order['geometry']['valid'] and hand_order['winningCount'] == 1, (width, scenario, hand_order)
                if hand_order['negativeControls'] is not None:
                    assert not hand_order['geometry']['legacyMonotonic'], (width, scenario, 'old viewport-X predicate should fail on the rotated seat', hand_order)
                    assert all(hand_order['negativeControls'].values()), (width, scenario, hand_order)

            if scenario == 'pairs-ron':
                labels = [label.replace('赤', '') for label in order_report[0]['actual']]
                assert len(labels) == 14 and all(labels[i] == labels[i+1] for i in range(0,14,2)), (width, labels)

            assert page.locator('#round-result-summary').is_visible(), (width, scenario, 'summary hidden')
            assert page.locator('#show-result').is_visible(), (width, scenario)
            assert page.locator('#show-result').inner_text() == '局の結果', (width, scenario)
            assert page.locator('#next-round').is_visible() == (meta['status'] == 'round-ended'), (width, scenario, meta)
            if meta['status'] == 'round-ended':
                assert page.locator('#next-round').inner_text() == '次の局へ', (width, scenario)
                round_button_fonts = page.evaluate('''() => {
                  const properties=['fontFamily','fontSize','fontWeight','lineHeight','letterSpacing'];
                  const values=selector=>{
                    const style=getComputedStyle(document.querySelector(selector));
                    return Object.fromEntries(properties.map(property=>[property,style[property]]));
                  };
                  return {show:values('#show-result'),next:values('#next-round')};
                }''')
                assert round_button_fonts['show'] == round_button_fonts['next'], (width, scenario, round_button_fonts)
            if width <= 430 and meta['status'] == 'round-ended' and not meta['winners']:
                fit = page.evaluate('''() => {
                  const rect = selector => { const r=document.querySelector(selector).getBoundingClientRect(); return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}; };
                  const viewport=window.visualViewport;
                  const table=rect('#local-table'), summary=rect('#round-result-summary'), controls=rect('#local-game-controls');
                  const show=rect('#show-result'), next=rect('#next-round');
                  const visibleBottom=(viewport?.offsetTop ?? 0)+(viewport?.height ?? innerHeight);
                  return {table,summary,controls,show,next,visibleBottom,
                    square:Math.abs(table.width-table.height)<1,
                    actionsVisible:show.top>=0&&next.top>=0&&show.bottom<=visibleBottom&&next.bottom<=visibleBottom,
                    actionsBeside:Math.abs(show.top-next.top)<1&&show.right<=next.left+1,
                    belowTable:summary.top>=table.bottom-1&&controls.top>=summary.bottom-1&&show.top>=table.bottom};
                }''')
                assert fit['square'] and fit['actionsVisible'] and fit['actionsBeside'] and fit['belowTable'], (width, scenario, fit)
            if meta['winners']:
                assert page.locator('.round-win-summary').count() == len(meta['winners']), (width, scenario, meta)
                seat_names = ['自分', 'CPU1', 'CPU2', 'CPU3']
                for result in meta['winners']:
                    section = page.locator(f'.winner-result[data-winner-id="{result["winnerId"]}"]')
                    winner_summary = page.locator(f'.round-win-summary').nth(meta['winners'].index(result))
                    method = 'ツモ' if result['winMethod'] == 'tsumo' else 'ロン'
                    score = score_summary_label(
                        result['scoreTier'], result['yakumanCount'], result['totalHanIncludingDora'], result['fu'])
                    expected_heading = f'{seat_names[result["winnerId"]]} {method}・{score}・{result["totalPoints"]:,}点'
                    assert winner_summary.locator('.round-summary-winner').inner_text() == expected_heading, (width, scenario, expected_heading)
                    yaku_lines = section.locator('ul').first.locator('li').all_inner_texts()
                    detail_yaku = [re.sub(r'\s+(?:\d+翻|役満|ダブル役満|トリプル役満|\d+倍役満)$', '', line) for line in yaku_lines]
                    assert detail_yaku == [DETAIL_YAKU_NAMES[yaku_id] for yaku_id in result['yaku']], (width, scenario, detail_yaku, result['yaku'])
                    result_total = ({1: '役満', 2: 'ダブル役満', 3: 'トリプル役満', 4: '4倍役満'}.get(
                        result['yakumanCount'], f'{result["yakumanCount"]}倍役満') if result['yakumanCount'] else
                        f'{result["totalHanIncludingDora"]}翻')
                    detail_text = section.inner_text()
                    assert f'合計：{result_total}' in detail_text, (width, scenario, detail_text)
                    assert '役合計：' not in detail_text and '役満：' not in detail_text, (width, scenario, detail_text)
                    summary_yaku = winner_summary.locator('.round-summary-yaku').inner_text()
                    expected_summary_parts = [
                        SUMMARY_YAKU_NAMES[yaku['id']] + ({1: ' 役満', 2: ' ダブル役満', 3: ' トリプル役満', 4: ' 4倍役満'}.get(
                            yaku['yakuman'], f' {yaku["yakuman"]}倍役満') if yaku['yakuman'] else '')
                        for yaku in result['yakuDetails']
                    ]
                    dora_total = sum(result['doraCounts'].values())
                    expected_summary = '・'.join(expected_summary_parts)
                    if dora_total:
                        expected_summary += ('・' if expected_summary else '') + f'ドラ{dora_total}'
                    assert summary_yaku == expected_summary, (width, scenario, expected_summary, summary_yaku)
                    assert winner_summary.evaluate('element => element.scrollWidth <= element.clientWidth'), (width, scenario, 'summary overflows horizontally')
                    assert winner_summary.locator('.round-summary-yaku').evaluate('element => element.scrollWidth <= element.clientWidth'), (width, scenario, 'yaku line overflows horizontally')
                    total = winner_summary.locator('.round-summary-value').inner_text()
                    expected_score = score_summary_label(
                        result['scoreTier'], result['yakumanCount'], result['totalHanIncludingDora'], result['fu'])
                    assert total == expected_score, (width, scenario, total, expected_score)
                    if result['yakumanCount'] > 0 or result['scoreTier'] == 'kazoe-yakuman':
                        assert '翻' not in total, (width, scenario, total)
                    if result['scoreTier'] != 'normal':
                        assert '符' not in total, (width, scenario, total)
                    if result['yakumanCount'] > 0:
                        assert '1役満' not in total, (width, scenario, total)
                    points = f'{result["totalPoints"]:,}点'
                    points_node = winner_summary.locator('.round-summary-points')
                    assert points_node.inner_text() == points, (width, scenario, result, points_node.inner_text())
                    detail_score = section.locator('.win-score').inner_text()
                    detail_points = re.search(r'獲得点数：.*?([\d,]+)点', detail_score)
                    assert detail_points and int(detail_points.group(1).replace(',', '')) == result['totalPoints'], (width, scenario, result, detail_score)
                    total_layout = winner_summary.locator('.round-summary-winner')
                    assert total_layout.evaluate('element => element.scrollWidth <= element.clientWidth'), (width, scenario, 'summary total overflows horizontally')
                    assert total_layout.evaluate('''element => {
                      const left=element.querySelector('.round-summary-value').getBoundingClientRect();
                      const right=element.querySelector('.round-summary-points').getBoundingClientRect();
                      return Math.abs(left.top-right.top)<1 && left.left>=element.getBoundingClientRect().left && right.right<=element.getBoundingClientRect().right;
                    }'''), (width, scenario, 'han/yakuman and points must share one line')
                    assert 'ドラ込み' not in winner_summary.inner_text(), (width, scenario)
                    assert not re.search(r'東\d局|本場|支払|供託|親連荘|親交代', winner_summary.inner_text()), (width, scenario, winner_summary.inner_text())
                cpu_winners = [result['winnerId'] for result in meta['winners'] if result['winnerId'] != 0]
                for player in meta['players'][1:]:
                    seat = page.locator(f'.concealed-hand[data-player-id="{player["id"]}"]')
                    if player['id'] in cpu_winners:
                        expected = player['handCount'] + (1 if meta['winners'][0]['winMethod'] == 'ron' else 0)
                        assert seat.locator('.revealed-tile').count() == expected, (width, scenario, player, expected)
                    else:
                        assert seat.locator('.tile-back').count() > 0 and seat.locator('svg').count() == 0, (width, scenario, player)
            else:
                expected = {'four-kans':'途中流局（四開槓）','kyuushu-kyuuhai':'途中流局（九種九牌）'}.get(meta['reason'], '流局')
                summary_lines = page.locator('#round-result-summary').locator('p').all_inner_texts()
                if meta['reason'] == 'draw':
                    names = ['自分','CPU1','CPU2','CPU3']
                    ready = [names[id] for id, value in enumerate(meta['tenpai']) if value]
                    ready_text = 'なし' if not ready else '、'.join(ready)
                    round_number = page.evaluate('window.roundEndTest.controller.match.roundNumber')
                    assert summary_lines == [f'東{round_number}局 {meta["settlement"]["honba"]}本場・流局', f'テンパイ：{ready_text}'], (width, scenario, summary_lines)
                    for player in meta['players'][1:]:
                        seat = page.locator(f'.concealed-hand[data-player-id="{player["id"]}"]')
                        if meta['tenpai'][player['id']]:
                            assert seat.locator('.revealed-tile').count() == player['handCount'], (width, scenario, player)
                            faces = seat.locator('.revealed-tile svg').evaluate_all('(tiles) => tiles.map(tile => tile.getAttribute("aria-label"))')
                            assert faces == (list(reversed(player['handLabels'])) if player['id'] == 2 else player['handLabels']), (width, scenario, player['id'], faces, player['handLabels'])
                            if player['id'] == 2:
                                screen_faces = seat.locator('.revealed-tile svg').evaluate_all('''tiles => [...tiles]
                                  .map(tile => ({label: tile.getAttribute('aria-label'), left: tile.getBoundingClientRect().left}))
                                  .sort((a, b) => a.left - b.left).map(tile => tile.label)''')
                                assert screen_faces == list(reversed(player['handLabels'])), (width, scenario, 'opposite CPU screen order', screen_faces, player['handLabels'])
                        else:
                            assert seat.locator('.tile-back').count() == player['handCount'] and seat.locator('svg').count() == 0, (width, scenario, player)
                        for tile_id in player['handIds'] + ([player['drawnId']] if player['drawnId'] else []):
                            assert tile_id not in page.locator('main').inner_html(), (width, scenario, player['id'], 'private tile ID leaked')

                    geometry = page.evaluate('''() => {
                      const rect = e => { const r=e.getBoundingClientRect(); return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}; };
                      const overlaps = (a,b) => Math.min(a.right,b.right)>Math.max(a.left,b.left)+.05 && Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+.05;
                      const table=rect(document.querySelector('.table'));
                      const faces=[...document.querySelectorAll('.table .concealed-hand .revealed-tile')];
                      const rivers=[...document.querySelectorAll('.table .river .river-tile .tile-svg')];
                      const hands=[...document.querySelectorAll('#player-hand svg,.table .concealed-hand .tile-back,.table .concealed-hand .revealed-tile')];
                      const melds=[...document.querySelectorAll('.table .open-meld svg,.table .concealed-kan-back')];
                      const center=rect(document.querySelector('#local-table .center-info'));
                      const violations=[];
                      for(const face of faces){
                        const r=rect(face);
                        if(r.left<table.left-.5||r.right>table.right+.5||r.top<table.top-.5||r.bottom>table.bottom+.5) violations.push({kind:'outside-table',rect:r});
                        for(const river of rivers) if(overlaps(r,rect(river))) violations.push({kind:'river',rect:r,other:rect(river)});
                        for(const other of hands) if(other!==face&&!face.contains(other)&&!other.contains(face)&&overlaps(r,rect(other))) violations.push({kind:'hand',rect:r,other:rect(other)});
                        for(const meld of melds) if(overlaps(r,rect(meld))) violations.push({kind:'meld',rect:r,other:rect(meld)});
                        if(overlaps(r,center)) violations.push({kind:'center',rect:r,other:center});
                      }
                      // A short viewport may scale the whole square table after
                      // the initial deal. Compare current CSS dimensions against
                      // another tile in the displayed table, before transforms.
                      const reference=document.querySelector('.table .concealed-hand .tile-back')
                        ?? document.querySelector('.table .river-tile .tile-svg');
                      const dimensions=element=>{const style=getComputedStyle(element);return {width:parseFloat(style.width),height:parseFloat(style.height)};};
                      const referenceSize=reference?dimensions(reference):null;
                      const sizes=faces.map(face=>{const size=dimensions(face);return referenceSize
                        ? Math.max(Math.abs(size.width-referenceSize.width),Math.abs(size.height-referenceSize.height)) : Infinity;
                      });
                      return {noHorizontalScroll:document.documentElement.scrollWidth<=innerWidth,
                        tileSizeMatchesDisplayedTable:sizes.every(delta=>delta<.2),violations,faces:faces.length};
                    }''')
                    assert geometry['noHorizontalScroll'] and geometry['tileSizeMatchesDisplayedTable'] and not geometry['violations'], (width, scenario, geometry)
                    assert geometry['faces'] == sum(player['handCount'] for player in meta['players'][1:] if meta['tenpai'][player['id']]), (width, scenario, geometry)
                else:
                    assert summary_lines == [expected], (width, scenario, summary_lines)
                assert page.locator('#round-result-summary').locator('.round-win-summary').count() == 0
                assert '翻' not in page.locator('#round-result-summary').inner_text()
            assert not page.locator('#public-winning-hands').count(), (width, 'old CPU hand block remains')
            page.locator('#show-result').click()
            assert page.locator('#result-dialog').is_visible(), (width, scenario, 'detail did not open')
            for hand_order in order_report:
                detail = page.locator(f'.winner-result[data-winner-id="{hand_order["id"]}"] .winning-hand')
                assert detail.locator('svg').evaluate_all('nodes => nodes.map(node => node.getAttribute("aria-label"))') == hand_order['expectedDetail'], (width, scenario, hand_order)
                assert detail.locator('li').evaluate_all('nodes => nodes.every((node,i) => { const box=node.getBoundingClientRect(); return box.width>0 && (!i || box.left>=nodes[i-1].getBoundingClientRect().right-0.1); })'), (width, scenario, 'detail visual order')

            if meta['reason'] == 'draw':
                ready_names = ['自分','CPU1','CPU2','CPU3']
                detail_hands = page.locator('#match-result .winning-hand')
                assert detail_hands.count() == sum(meta['tenpai']), (width, scenario, 'detail hand count')
                for id, is_tenpai in enumerate(meta['tenpai']):
                    hand = page.locator(f'#match-result .winning-hand[aria-label="{ready_names[id]}の流局手牌"]')
                    assert hand.count() == int(is_tenpai), (width, scenario, id, 'detail visibility')
                detail_html = page.locator('#match-result').inner_html()
                for player in meta['players'][1:]:
                    for tile_id in player['handIds'] + ([player['drawnId']] if player['drawnId'] else []):
                        assert tile_id not in detail_html, (width, scenario, player['id'], 'detail leaked tile ID')
            ron_results = [result for result in meta['winners'] if result['winMethod'] == 'ron']
            if scenario == 'adjusted-cpu1-ron':
                assert meta['settlement']['honba'] == 2 and meta['settlement']['depositPoints'] == 3000, (width, scenario, meta['settlement'])
                assert meta['settlement']['paymentPoints'] > meta['winners'][0]['totalPoints'], (width, scenario, meta)
                settlement_text = page.locator('#match-result').inner_text()
                assert '本場600点' in settlement_text and '供託：CPU1 ＋3000点' in settlement_text, (width, scenario, settlement_text)
            if ron_results:
                shared_id = ron_results[0]['winningTileId']
                id_copies = page.evaluate('''tileId => {
                  const game=window.roundEndTest.controller.game;
                  const physical=[...game.liveWall,...game.deadWall,...game.players.flatMap(player=>[
                    ...player.hand,...(player.drawnTile?[player.drawnTile]:[]),...player.river,
                    ...(player.melds??[]).flatMap(meld=>meld.tiles)])];
                  const count=selector=>[...document.querySelectorAll(selector)].filter(element=>element.dataset.tileId===tileId).length;
                  return {stateCount:physical.filter(tile=>tile.id===tileId).length,
                    stateUnique:new Set(physical.map(tile=>tile.id)).size===physical.length,
                    river:count('.river [data-tile-id]'),details:count('#win-result .winning-hand [data-tile-id]'),
                    cpuSeats:count('.concealed-hand [data-tile-id]'),main:count('main [data-tile-id]')};
                }''', shared_id)
                assert id_copies == {'stateCount':1,'stateUnique':True,'river':1,
                    'details':0,'cpuSeats':0,'main':3 if any(result['winnerId'] == 0 for result in ron_results) else 1}, (width, scenario, id_copies)
            if meta['status'] == 'match-ended':
                assert page.locator('#result-title').inner_text() == '東風戦終了'
                assert not page.locator('#next-round').is_visible()
            page.locator('#view-table').click()
            assert not page.locator('#result-dialog').is_visible()
            assert page.locator('#round-result-summary').is_visible()
            page.locator('#show-result').click()
            assert page.locator('#result-dialog').is_visible()
            page.locator('#view-table').click()
            variant_reports.append({'handOrder': order_report, 'scenario': scenario, 'winners': len(meta['winners']), 'status': meta['status'],
                'scores': [{'tier':winner['scoreTier'],'han':winner['totalHanIncludingDora'],'yakuman':winner['yakumanCount'],
                    'points':winner['totalPoints']} for winner in meta['winners']]})

        rendered_scores = [score for variant in variant_reports for score in variant['scores']]
        assert any(score['tier'] == 'mangan' and score['han'] == 5 for score in rendered_scores), (width, 'mangan not covered', rendered_scores)
        assert any(score['tier'] == 'haneman' and score['han'] == 6 for score in rendered_scores), (width, 'haneman not covered', rendered_scores)
        assert any(score['tier'] == 'yakuman' and score['points'] == 32000 for score in rendered_scores), (width, 'child yakuman ron not covered', rendered_scores)

        # Use the real Controller button once, then dispatch a second click to
        # prove the already-started transition cannot advance the same result twice.
        next_meta = page.evaluate('(name) => window.roundEndTest.prepare(name)', 'cpu1-tsumo')
        assert page.locator('#next-round').is_visible()
        assert page.locator('#round-result-summary').inner_text().find('点') >= 0
        page.locator('#next-round').click()
        after_next = page.evaluate('''() => ({status:window.roundEndTest.controller.match.status,
          roundNumber:window.roundEndTest.controller.match.roundNumber,closed:!document.querySelector('#result-dialog').open,
          summaryHidden:document.querySelector('#round-result-summary').hidden,showHidden:document.querySelector('#show-result').hidden,
          nextHidden:document.querySelector('#next-round').hidden,win:window.roundEndTest.controller.game.winResult,
          faces:document.querySelectorAll('.concealed-hand .revealed-tile').length,
          backs:[1,2,3].every(id=>document.querySelectorAll(`.concealed-hand[data-player-id="${id}"] .tile-back`).length>0)})''')
        assert after_next['status'] == 'playing' and after_next['closed'] and after_next['summaryHidden'] and after_next['showHidden'] and after_next['nextHidden'] and after_next['win'] is None and after_next['faces'] == 0 and after_next['backs'], (width, after_next)
        assert page.locator('#round-result-summary').inner_text() == '', (width, 'previous round points remain after advancing')
        page.evaluate("document.querySelector('#next-round').dispatchEvent(new MouseEvent('click',{bubbles:true}))")
        assert page.evaluate('window.roundEndTest.controller.match.roundNumber') == after_next['roundNumber'], (width, 'double progression')

        # East 4 final draw leaves the last table visible and hides next round.
        final = page.evaluate('(name) => window.roundEndTest.prepare(name, "finish", false, true)', 'match-end')
        assert final['status'] == 'match-ended' and not page.locator('#result-dialog').is_visible()
        assert not page.locator('#next-round').is_visible()
        assert page.locator('#round-result-summary').locator('p').all_inner_texts() == ['東4局 0本場・流局', 'テンパイ：CPU2']
        page.evaluate('''() => {
          const {controller}=window.roundEndTest;
          window.roundEndTest.matchResultStandingsRestore={
            match:controller.match,playerNames:[...controller.playerNames],
          };
          controller.match={...controller.match,format:'tonnan',points:[40000,30000,20000,-90000]};
          controller.playerNames=['CPU1','CPU2','You','CPU3'];
          window.roundEndTest.render();
        }''')
        assert page.locator('#show-result').is_visible()
        assert page.locator('#show-result').inner_text() == '局の結果'
        assert page.locator('#show-match-result').is_visible()
        assert page.locator('#show-match-result').inner_text() == '順位確認'
        final_button_fonts = page.evaluate('''() => {
          const properties=['fontFamily','fontSize','fontWeight','lineHeight','letterSpacing'];
          const values=selector=>{
            const style=getComputedStyle(document.querySelector(selector));
            return Object.fromEntries(properties.map(property=>[property,style[property]]));
          };
          return {round:values('#show-result'),match:values('#show-match-result')};
        }''')
        assert final_button_fonts['round'] == final_button_fonts['match'], (width, final_button_fonts)
        if width <= 430:
            final_actions = page.evaluate('''() => {
              const round=document.querySelector('#show-result').getBoundingClientRect();
              const match=document.querySelector('#show-match-result').getBoundingClientRect();
              return {round,match,within:round.left>=0&&match.right<=innerWidth,
                sameRow:Math.abs(round.top-match.top)<1,notOverlapping:round.right<=match.left};
            }''')
            assert final_actions['within'] and final_actions['sameRow'] and final_actions['notOverlapping'], (width, final_actions)

        def select_language(locale):
            if page.locator('html').get_attribute('lang') == locale:
                return
            toggle = page.locator('#main-menu-toggle')
            if toggle.get_attribute('aria-expanded') != 'true':
                toggle.click()
            page.locator(f'#menu-language-{locale}').click()
            page.wait_for_function('(locale) => document.documentElement.lang === locale', arg=locale)
            if toggle.get_attribute('aria-expanded') == 'true':
                toggle.click()

        def verify_standings(locale, expected_rows, screenshot_suffix):
            page.locator('#show-match-result').click()
            dialog_title = 'Match results' if locale == 'en' else '対局結果'
            format_title = 'Hanchan (East–South)' if locale == 'en' else '半荘戦'
            page.locator('#match-result-dialog').wait_for(state='visible')
            assert page.locator('#match-result-title').inner_text() == dialog_title
            assert page.locator('#match-result-body .match-result-format').inner_text() == format_title
            actual = page.locator('#match-result-body .match-result-standings li').evaluate_all(
                'rows => rows.map(row => [...row.children].map(cell => cell.textContent))')
            assert actual == expected_rows, (ENGINE, width, locale, actual, expected_rows)
            layout = measure_match_result_standings(page)
            if width in (320, 375, 390, 1280):
                print(json.dumps({'engine':ENGINE,'locale':locale,'viewport':[width,height],
                    'scenario':screenshot_suffix,'standingsTextGeometry':layout}, ensure_ascii=False), flush=True)
                page.screenshot(path=str(OUT / f'{ENGINE}-{width}x{height}-match-standings-{screenshot_suffix}.png'), full_page=True)
            assert_match_result_standings_unoverlapped(layout)
            page.locator('#match-result-close').click()
            assert not page.locator('#match-result-dialog').is_visible()
            assert page.locator('#show-match-result').evaluate('(button) => document.activeElement === button')

        select_language('en')
        page.evaluate("window.roundEndTest.controller.playerNames=['CPU1','CPU2','You','CPU3']; window.roundEndTest.render()")
        en_expected = [
            ['Rank 1','CPU1','40,000 points'],
            ['Rank 2','CPU2','30,000 points'],
            ['Rank 3','You','20,000 points'],
            ['Rank 4','CPU3','-90,000 points'],
        ]
        verify_standings('en', en_expected, 'english-repro-names')
        long_english_names = ['Very long English player name that must wrap cleanly without covering other columns',
            'Another extended English display name for CPU2', 'You', 'CPU3']
        page.evaluate('(names) => { window.roundEndTest.controller.playerNames=names; window.roundEndTest.render(); }', long_english_names)
        long_en_expected = [
            ['Rank 1',long_english_names[0],'40,000 points'],
            ['Rank 2',long_english_names[1],'30,000 points'],
            ['Rank 3','You','20,000 points'],
            ['Rank 4','CPU3','-90,000 points'],
        ]
        verify_standings('en', long_en_expected, 'english-long-names')
        select_language('ja')
        long_japanese_names = ['とても長い表示名を含むプレイヤー','二番目に長い日本語の表示名を持つCPU2','You','三番目に長い表示名を持つCPU3']
        page.evaluate('(names) => { window.roundEndTest.controller.playerNames=names; window.roundEndTest.render(); }', long_japanese_names)
        ja_expected = [
            ['1位',long_japanese_names[0],'40,000点'],
            ['2位',long_japanese_names[1],'30,000点'],
            ['3位','You','20,000点'],
            ['4位',long_japanese_names[3],'-90,000点'],
        ]
        verify_standings('ja', ja_expected, 'japanese-long-names')

        before_match_result = page.evaluate('''() => ({status:window.roundEndTest.controller.match.status,
          points:[...window.roundEndTest.controller.match.points],round:window.roundEndTest.controller.match.roundNumber,
          nextHidden:document.querySelector('#next-round').hidden})''')
        page.locator('#show-match-result').click()
        page.locator('#match-result-dialog').wait_for(state='visible')
        assert page.locator('#match-result-title').inner_text() == '対局結果'
        assert page.locator('#match-result-body').locator('.match-result-format').inner_text() == '半荘戦'
        match_result_actions = page.evaluate('''() => {
          const close=document.querySelector('#match-result-close').getBoundingClientRect();
          const next=document.querySelector('#match-result-new-game').getBoundingClientRect();
          const dialog=document.querySelector('#match-result-dialog').getBoundingClientRect();
          return {closeLeft:close.left < next.left, sameRow:Math.abs(close.top-next.top)<1,
            noOverlap:close.right<=next.left, contained:close.left>=dialog.left&&next.right<=dialog.right,
            singleLine:[close,next].every(rect=>rect.height<=44)};
        }''')
        assert all(match_result_actions.values()), (width, match_result_actions)
        assert page.locator('#match-result-body .match-result-standings li').count() == 4
        standing_text = page.locator('#match-result-body .match-result-standings').inner_text()
        assert 'とても長い表示名を含むプレイヤー' in standing_text
        assert '点数増減' not in standing_text and '＋' not in standing_text and '－' not in standing_text
        actual_standings = page.locator('#match-result-body .match-result-standings li').evaluate_all(
            'rows => rows.map(row => [...row.children].map(cell => cell.textContent))')
        assert actual_standings == ja_expected, (width, actual_standings, ja_expected)
        standings_layout = measure_match_result_standings(page)
        if width in (320, 375, 390, 1280):
            print(json.dumps({'engine':ENGINE,'locale':'ja','viewport':[width,height],
                'scenario':'japanese-long-names','standingsTextGeometry':standings_layout}, ensure_ascii=False), flush=True)
            page.screenshot(path=str(OUT / f'{ENGINE}-{width}x{height}-match-standings-japanese-long-names.png'), full_page=True)
        assert_match_result_standings_unoverlapped(standings_layout)
        page.set_viewport_size({'width': width, 'height': 320})
        dialog_layout = page.evaluate('''() => {
          const dialog=document.querySelector('#match-result-dialog'),body=document.querySelector('#match-result-body');
          const close=document.querySelector('#match-result-close'),rect=close.getBoundingClientRect();
          body.scrollTop=body.scrollHeight;
          return {overflow:getComputedStyle(body).overflowY,scrollHeight:body.scrollHeight,clientHeight:body.clientHeight,
            scrollTop:body.scrollTop,footerBottom:close.getBoundingClientRect().bottom,
            closeSingleLine:getComputedStyle(close).whiteSpace==='nowrap' && rect.height<=44,
            horizontalOverflow:dialog.scrollWidth>dialog.clientWidth};
        }''')
        assert dialog_layout['overflow'] == 'auto' and dialog_layout['scrollHeight'] > dialog_layout['clientHeight'] and dialog_layout['scrollTop'] > 0, (width, dialog_layout)
        assert not dialog_layout['horizontalOverflow'] and dialog_layout['footerBottom'] <= 320, (width, dialog_layout)
        assert dialog_layout['closeSingleLine'], (width, dialog_layout)
        assert page.locator('#match-result-close').inner_text() == '閉じる'
        page.locator('#match-result-close').click()
        assert not page.locator('#match-result-dialog').is_visible()
        assert page.locator('#show-match-result').evaluate('(button) => document.activeElement === button')
        assert page.evaluate('''() => ({status:window.roundEndTest.controller.match.status,
          points:[...window.roundEndTest.controller.match.points],round:window.roundEndTest.controller.match.roundNumber,
          nextHidden:document.querySelector('#next-round').hidden})''') == before_match_result
        page.evaluate('''() => {
          const {controller,resultDialog}=window.roundEndTest;
          const restore=window.roundEndTest.matchResultStandingsRestore;
          controller.match=restore.match;
          controller.playerNames=restore.playerNames;
          // Reset ResultDialog's settlement-reference cache before rendering
          // the restored East-only result in the later regression scenarios.
          resultDialog.update({...restore.match,lastSettlement:null});
          delete window.roundEndTest.matchResultStandingsRestore;
          window.roundEndTest.render();
        }''')
        page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
        page.evaluate('''() => {
          window.matchResultReopenDebug={targetClicks:0,rootClicks:0,enterKeys:0};
          document.querySelector('#show-match-result').addEventListener('click',()=>window.matchResultReopenDebug.targetClicks++,true);
          document.querySelector('#show-match-result').addEventListener('keydown',event=>{
            if(event.key==='Enter')window.matchResultReopenDebug.enterKeys++;
          },true);
          document.querySelector('#local-game-controls').addEventListener('click',event=>{
            if(event.target.closest('#show-match-result'))window.matchResultReopenDebug.rootClicks++;
          },true);
        }''')
        page.keyboard.press('Enter')
        try:
            page.wait_for_function("document.querySelector('#match-result-dialog').open", timeout=5000)
        except PlaywrightTimeoutError as error:
            debug = page.evaluate('''() => {
              const dialog=document.querySelector('#match-result-dialog');
              const button=document.querySelector('#show-match-result');
              const rect=button.getBoundingClientRect();
              const hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
              return {viewport:[innerWidth,innerHeight],dialogOpen:dialog.open,newGameDialogOpen:document.querySelector('#new-game-dialog').open,
                resultOpenClass:document.documentElement.classList.contains('result-open'),activeElement:document.activeElement?.id,
                button:{hidden:button.hidden,disabled:button.disabled,text:button.textContent,rect:{left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom},
                  hit:hit?.id||hit?.tagName,hitClass:typeof hit?.className==='string'?hit.className:''},
                dialogList:[...document.querySelectorAll('dialog')].filter(item=>item.open).map(item=>item.id),
                bodyScrollTop:document.querySelector('#match-result-body').scrollTop,scrollY,
                clickEvents:window.matchResultReopenDebug};
            }''')
            page.screenshot(path=str(OUT / f'{ENGINE}-{width}x{height}-match-result-reopen-failure.png'), full_page=True)
            raise AssertionError(f'match result did not reopen after Enter activation at {width}x{height}: {debug}') from error
        assert page.evaluate('window.matchResultReopenDebug') == {'targetClicks':1,'rootClicks':1,'enterKeys':1}, (width, page.evaluate('window.matchResultReopenDebug'))
        page.locator('#match-result-dialog').wait_for(state='visible')
        assert page.locator('#match-result-body').evaluate('(body) => body.scrollTop === 0')
        reopen_diagnostic_path = OUT / f'{ENGINE}-{width}x{height}-result-reopen-diagnostic.json'
        with ResultReopenTrace(page, ENGINE == 'webkit' and (width, height) in ((1280, 800), (320, 480))) as trace:
            try:
                trace.mark('before-match-close')
                page.locator('#match-result-close').click()
                trace.mark('after-match-close')
                page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
                trace.mark('before-viewport-restore')
                page.set_viewport_size({'width': width, 'height': height})
                trace.mark('after-viewport-restore')
                page.evaluate('''async () => {
                  const { ResultDialog } = await import('/heibon-mahjong/src/ui/result-dialog.ts');
                  const originalOpen = ResultDialog.prototype.open;
                  const registeredButton = document.querySelector('#show-result');
                  const panel = document.querySelector('#local-game-controls');
                  const debug = window.resultReopenDebug = {
                    buttonClicks: 0, panelClicks: 0, openAttempts: [], events: [], eventLimit: 48,
                  };
                  Object.defineProperty(debug, 'registeredButton', { value: registeredButton });
                  Object.defineProperty(debug, 'registeredPanel', { value: panel });
                  const snapshot = instance => ({
                    resultAvailable: instance.resultAvailable,
                    mode: instance.mode,
                    hasResult: Boolean(instance.result),
                    resultOpen: instance.dialog.open,
                    newGameOpen: document.querySelector('#new-game-dialog').open,
                  });
                  ResultDialog.prototype.open = function (...args) {
                    const attempt = { before: snapshot(this) };
                    debug.openAttempts.push(attempt);
                    try {
                      const value = originalOpen.apply(this, args);
                      attempt.after = snapshot(this);
                      return value;
                    } catch (error) {
                      attempt.error = String(error);
                      attempt.after = snapshot(this);
                      throw error;
                    }
                  };
                  const describeNode = node => {
                    if (!(node instanceof Element)) return { nodeName: node?.nodeName ?? null };
                    const style = getComputedStyle(node);
                    const rect = node.getBoundingClientRect();
                    return {
                      tag: node.tagName.toLowerCase(), id: node.id || null,
                      className: typeof node.className === 'string' ? node.className : null,
                      rect: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom,
                        width: rect.width, height: rect.height },
                      zIndex: style.zIndex, pointerEvents: style.pointerEvents,
                      visibility: style.visibility, display: style.display,
                    };
                  };
                  const buttonSnapshot = (button, currentButton) => {
                    if (!button) return null;
                    const style = getComputedStyle(button);
                    const rect = button.getBoundingClientRect();
                    return {
                      isConnected: button.isConnected,
                      sameAsRegisteredButton: button === registeredButton,
                      isSameNodeAsRegisteredButton: Boolean(registeredButton && button.isSameNode(registeredButton)),
                      isCurrentButton: button === currentButton,
                      hidden: button.hidden, disabled: button.disabled,
                      computed: { visibility: style.visibility, display: style.display,
                        pointerEvents: style.pointerEvents },
                      rect: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom,
                        width: rect.width, height: rect.height },
                    };
                  };
                  const stateSnapshot = () => {
                    const currentButton = document.querySelector('#show-result');
                    const currentPanel = document.querySelector('#local-game-controls');
                    const resultDialog = window.roundEndTest.resultDialog;
                    const dialogs = {
                      result: document.querySelector('#result-dialog'),
                      matchResult: document.querySelector('#match-result-dialog'),
                      newGame: document.querySelector('#new-game-dialog'),
                    };
                    const match = window.roundEndTest.controller.match;
                    return {
                      matchStatus: match.status,
                      hasSettlement: Boolean(match.lastSettlement),
                      resultAvailable: resultDialog.resultAvailable,
                      resultMode: resultDialog.mode,
                      hasResult: Boolean(resultDialog.result),
                      resultDialogOpen: dialogs.result.open,
                      matchResultDialogOpen: dialogs.matchResult.open,
                      newGameDialogOpen: dialogs.newGame.open,
                      activeElement: document.activeElement?.id || document.activeElement?.tagName?.toLowerCase() || null,
                      openDialogs: [...document.querySelectorAll('dialog[open]')].map(dialog => dialog.id),
                      showResultRegisteredButton: buttonSnapshot(registeredButton, currentButton),
                      showResultCurrentButton: buttonSnapshot(currentButton, currentButton),
                      panelIdentity: { registeredIsConnected: Boolean(panel?.isConnected),
                        sameAsCurrentPanel: panel === currentPanel,
                        currentIsConnected: Boolean(currentPanel?.isConnected) },
                      resultDialogUsesRegisteredButton: resultDialog.localReopen === registeredButton,
                    };
                  };
                  const hitTestSnapshot = () => {
                    const button = document.querySelector('#show-result');
                    if (!button) return { available: false };
                    const rect = button.getBoundingClientRect();
                    const x = rect.left + rect.width / 2;
                    const y = rect.top + rect.height / 2;
                    const stack = document.elementsFromPoint(x, y);
                    return {
                      available: true,
                      coordinate: { x, y, source: 'button bounding-box center snapshot; not the observed Playwright input coordinate' },
                      elementFromPoint: describeNode(document.elementFromPoint(x, y)),
                      elementsFromPoint: stack.slice(0, 8).map(describeNode),
                    };
                  };
                  const eventTargets = [
                    ['document', document], ['button-at-registration', registeredButton], ['panel', panel],
                  ].filter(([, target]) => target);
                  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click']) {
                    for (const [targetName, target] of eventTargets) {
                      for (const capture of [true, false]) {
                        target.addEventListener(type, event => {
                          if (debug.events.length >= debug.eventLimit) return;
                          const currentButton = document.querySelector('#show-result');
                          const path = event.composedPath();
                          debug.events.push({
                            type, listenerTarget: targetName, listenerPhase: capture ? 'capture' : 'bubble',
                            target: describeNode(event.target),
                            currentTarget: { listener: targetName, node: describeNode(target) },
                            eventPhase: event.eventPhase,
                            clientX: Number.isFinite(event.clientX) ? event.clientX : null,
                            clientY: Number.isFinite(event.clientY) ? event.clientY : null,
                            pointerType: 'pointerType' in event ? event.pointerType : null,
                            button: 'button' in event ? event.button : null,
                            relationToShowResult: {
                              targetIsRegisteredButton: event.target === registeredButton,
                              pathIncludesRegisteredButton: path.includes(registeredButton),
                              targetIsCurrentButton: event.target === currentButton,
                              pathIncludesCurrentButton: Boolean(currentButton && path.includes(currentButton)),
                            },
                            resultOpenAttemptsAtEvent: debug.openAttempts.length,
                          });
                        }, capture);
                      }
                    }
                  }
                  debug.beforeClick = stateSnapshot();
                  debug.hitTestBefore = hitTestSnapshot();
                  debug.playwrightCoordinateNote = 'Actual input coordinates are available only from captured pointer/mouse events; the center hit-test is not proof of the click target.';
                  document.querySelector('#show-result').addEventListener('click', () => debug.buttonClicks++, true);
                  document.querySelector('#local-game-controls').addEventListener('click', event => {
                    if (event.target.closest('#show-result')) debug.panelClicks++;
                  }, true);
                }''')
                trace.mark('before-result-click')
                page.locator('#show-result').click()
                trace.mark('after-result-click')
                page.evaluate('''() => {
                  const debug = window.resultReopenDebug;
                  const resultDialog = document.querySelector('#result-dialog');
                  const registeredPanel = debug.registeredPanel;
                  const currentPanel = document.querySelector('#local-game-controls');
                  debug.afterClick = (() => {
                    const match = window.roundEndTest.controller.match;
                    const instance = window.roundEndTest.resultDialog;
                    const button = document.querySelector('#show-result');
                    const style = getComputedStyle(button);
                    const rect = button.getBoundingClientRect();
                    return {
                      matchStatus: match.status, hasSettlement: Boolean(match.lastSettlement),
                      resultAvailable: instance.resultAvailable, resultMode: instance.mode,
                      hasResult: Boolean(instance.result), resultDialogOpen: resultDialog.open,
                      matchResultDialogOpen: document.querySelector('#match-result-dialog').open,
                      newGameDialogOpen: document.querySelector('#new-game-dialog').open,
                      activeElement: document.activeElement?.id || document.activeElement?.tagName?.toLowerCase() || null,
                      openDialogs: [...document.querySelectorAll('dialog[open]')].map(dialog => dialog.id),
                      showResultRegisteredButton: (() => {
                        const node = debug.registeredButton;
                        if (!node) return null;
                        const nodeStyle = getComputedStyle(node);
                        const nodeRect = node.getBoundingClientRect();
                        return { isConnected: node.isConnected, sameAsCurrentButton: node === button,
                          hidden: node.hidden, disabled: node.disabled,
                          computed: { visibility: nodeStyle.visibility, display: nodeStyle.display,
                            pointerEvents: nodeStyle.pointerEvents },
                          rect: { left: nodeRect.left, top: nodeRect.top, right: nodeRect.right, bottom: nodeRect.bottom,
                            width: nodeRect.width, height: nodeRect.height } };
                      })(),
                      showResultCurrentButton: {
                        isConnected: button.isConnected,
                        sameAsRegisteredButton: button === debug.registeredButton,
                        isSameNodeAsRegisteredButton: Boolean(debug.registeredButton && button.isSameNode(debug.registeredButton)),
                        hidden: button.hidden, disabled: button.disabled,
                        computed: { visibility: style.visibility, display: style.display, pointerEvents: style.pointerEvents },
                        rect: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom,
                          width: rect.width, height: rect.height },
                      },
                      panelIdentity: { registeredIsConnected: Boolean(registeredPanel?.isConnected),
                        sameAsCurrentPanel: registeredPanel === currentPanel,
                        currentIsConnected: Boolean(currentPanel?.isConnected) },
                      resultDialogUsesRegisteredButton: instance.localReopen === debug.registeredButton,
                    };
                  })();
                  const button = document.querySelector('#show-result');
                  const rect = button.getBoundingClientRect();
                  const x = rect.left + rect.width / 2;
                  const y = rect.top + rect.height / 2;
                  const describe = element => {
                    if (!(element instanceof Element)) return { nodeName: element?.nodeName ?? null };
                    const style = getComputedStyle(element);
                    const bounds = element.getBoundingClientRect();
                    return { tag: element.tagName.toLowerCase(), id: element.id || null,
                      className: typeof element.className === 'string' ? element.className : null,
                      zIndex: style.zIndex, pointerEvents: style.pointerEvents,
                      rect: { left: bounds.left, top: bounds.top, right: bounds.right, bottom: bounds.bottom,
                        width: bounds.width, height: bounds.height } };
                  };
                  debug.hitTestAfter = {
                    coordinate: { x, y, source: 'button bounding-box center snapshot; not the observed Playwright input coordinate' },
                    elementFromPoint: describe(document.elementFromPoint(x, y)),
                    elementsFromPoint: document.elementsFromPoint(x, y).slice(0, 8).map(describe),
                  };
                }''')
                result_reopen_snapshot = page.evaluate('window.resultReopenDebug')
                save_report(reopen_diagnostic_path, result_reopen_snapshot)
                assert page.locator('#result-title').inner_text() == '東風戦終了'
                assert not page.locator('#next-round').is_visible()
                assert page.locator('#result-dialog #result-new-game').count() == 0
                assert page.locator('#match-result-dialog #match-result-new-game').inner_text() == '次の対局を始める'
                if not page.locator('#result-dialog').is_visible():
                    debug = page.evaluate('''() => {
                  const rect=element=>{const r=element.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
                  const result=document.querySelector('#result-dialog'),view=document.querySelector('#view-table');
                  const match=document.querySelector('#match-result-dialog'),reopen=document.querySelector('#show-result');
                  return {viewport:[innerWidth,innerHeight],resultOpen:result.open,resultDisplay:getComputedStyle(result).display,
                    resultRect:rect(result),viewRect:rect(view),viewDisplay:getComputedStyle(view).display,
                    resultOpenClass:document.documentElement.classList.contains('result-open'),matchOpen:match.open,
                    newGameOpen:document.querySelector('#new-game-dialog').open,showResult:{hidden:reopen.hidden,disabled:reopen.disabled},
                    status:window.roundEndTest.controller.match.status,hasSettlement:Boolean(window.roundEndTest.controller.match.lastSettlement),
                    activeElement:document.activeElement?.id,openDialogs:[...document.querySelectorAll('dialog[open]')].map(dialog=>dialog.id)};
                    }''')
                    debug['resultReopen'] = page.evaluate('window.resultReopenDebug')
                    debug['pageErrors'] = errors
                    debug['consoleErrors'] = console_errors
                    diagnostic = page.evaluate('window.resultReopenDebug')
                    diagnostic['failureState'] = debug
                    diagnostic['pageErrors'] = list(errors)
                    diagnostic['consoleErrors'] = list(console_errors)
                    save_report(reopen_diagnostic_path, diagnostic)
                    observe(page.screenshot, path=str(OUT / f'{ENGINE}-{width}x{height}-result-reopen-failure.png'),
                            full_page=True, mask=[page.locator('#local-table, #online-table, #round-result-summary, #result-body, #match-result-body')])
                    raise AssertionError(f'result dialog did not reopen after closing match results at {width}x{height}: {debug}')
                result_reopen = page.evaluate('window.resultReopenDebug')
                result_reopen['pageErrors'] = list(errors)
                result_reopen['consoleErrors'] = list(console_errors)
                save_report(reopen_diagnostic_path, result_reopen)
                assert result_reopen['buttonClicks'] == 1 and result_reopen['panelClicks'] == 1, (width, result_reopen)
                assert len(result_reopen['openAttempts']) == 1, (width, result_reopen)
                assert result_reopen['openAttempts'][0]['before'] == {
                    'resultAvailable': True, 'mode': 'local', 'hasResult': True,
                    'resultOpen': False, 'newGameOpen': False,
                }, (width, result_reopen)
                assert result_reopen['openAttempts'][0]['after']['resultOpen'], (width, result_reopen)
                assert page.locator('#view-table').is_visible(), page.evaluate('''() => {
                  const button=document.querySelector('#view-table'),r=button.getBoundingClientRect();
                  return {display:getComputedStyle(button).display,rect:{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
                }''')
            finally:
                trace.mark('test-exit')
                timeline = trace.finish()
                if timeline is not None:
                    save_report(reopen_diagnostic_path.with_name(
                        reopen_diagnostic_path.name.replace('-diagnostic.json', '-timeline.json')), timeline)
                    events = [entry for entry in timeline['timeline'] if entry['kind'] == 'event' and entry['phase'] == 'window-capture']
                    print('Result reopen timeline summary: ' + json.dumps({
                        'viewport': [width, height], 'stopped': timeline['stopped'],
                        'limit': timeline['limit'], 'dropped': timeline['dropped'],
                        'marks': timeline['marks'],
                        'events': [{'type': event['type'], 'target': event['target'],
                                    'defaultPrevented': event['defaultPrevented']} for event in events],
                    }), flush=True)
        page.locator('#view-table').click()
        page.locator('#show-match-result').click()
        page.locator('#match-result-new-game').click()
        page.locator('#confirm-new-game').click()
        reset = page.evaluate('''() => {
          const game=window.roundEndTest.controller.game,html=document.querySelector('main').innerHTML;
          return {status:window.roundEndTest.controller.match.status,summaryHidden:document.querySelector('#round-result-summary').hidden,
            showHidden:document.querySelector('#show-result').hidden,dialogOpen:document.querySelector('#result-dialog').open,
            faces:document.querySelectorAll('.concealed-hand .tile-svg').length,
            privateIds:game.players.slice(1).flatMap(player=>[...player.hand,...(player.drawnTile?[player.drawnTile]:[])]).every(tile=>!html.includes(tile.id))};
        }''')
        assert reset == {'status':'playing','summaryHidden':True,'showHidden':True,'dialogOpen':False,'faces':0,'privateIds':True}, (width, reset)
        # Render a real English hand result with yaku, Han, Fu, payment detail,
        # and the expandable Fu breakdown. Inspect painted text ranges so a
        # fixed element box cannot hide text escaping or colliding with a peer.
        if (width,height) in ((320,568),(375,667),(390,844),(1280,800),(320,480),(375,547)):
            select_language('en')
            english_result = page.evaluate("window.roundEndTest.prepare('human-tsumo')")
            assert english_result['status'] == 'round-ended', english_result
            page.locator('#show-result').click()
            assert page.locator('#result-dialog').is_visible()
            assert page.locator('#result-title').inner_text() == 'Tsumo win'
            assert 'Yaku in this hand' in page.locator('#result-body').inner_text()
            assert 'Han' in page.locator('#result-body').inner_text() and 'Fu:' in page.locator('#result-body').inner_text()
            page.locator('#result-body details.fu-details').evaluate('node=>node.open=true')
            assert 'Fu breakdown' in page.locator('#result-body').inner_text()
            geometry = page.locator('#result-body').evaluate('''body=>{
              const left=body.getBoundingClientRect().left+body.clientLeft;
              const right=left+body.clientWidth;
              const texts=[...body.querySelectorAll('h1,h2,h3,p,li,summary')]
                .filter(node=>node.getClientRects().length>0&&!node.closest('.winning-hand')).map(node=>{
                const range=document.createRange();range.selectNodeContents(node);
                return {text:node.textContent.trim(),rects:[...range.getClientRects()].map(r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom}))};
              }).filter(item=>item.text);
              const overlaps=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.5&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.5;
              const collisions=[];
              for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++)for(const a of texts[i].rects)for(const b of texts[j].rects)if(overlaps(a,b))collisions.push([texts[i].text,texts[j].text,a,b]);
              const overflow=texts.flatMap(item=>item.rects.filter(r=>r.left<left-.5||r.right>right+.5).map(r=>({text:item.text,rect:r})));
              const dialog=document.querySelector('#result-dialog'),footer=document.querySelector('#view-table').getBoundingClientRect();
              return {viewport:{width:innerWidth,height:innerHeight},body:{left,right,scrollWidth:body.scrollWidth,clientWidth:body.clientWidth,
                scrollHeight:body.scrollHeight,clientHeight:body.clientHeight},documentWidth:document.documentElement.scrollWidth,
                dialogWidth:dialog.scrollWidth,dialogClientWidth:dialog.clientWidth,footerBottom:footer.bottom,textCount:texts.length,
                text:texts.map(item=>item.text).join(' '),collisions,overflow};
            }''')
            assert geometry['textCount'] > 0 and not geometry['collisions'] and not geometry['overflow'], (ENGINE,width,height,geometry)
            assert geometry['body']['scrollWidth'] <= geometry['body']['clientWidth'] + 1 and geometry['documentWidth'] <= width + 1, (ENGINE,width,height,geometry)
            assert geometry['dialogWidth'] <= geometry['dialogClientWidth'] + 1 and geometry['footerBottom'] <= height + 1, (ENGINE,width,height,geometry)
            assert not re.search(r'[\u3040-\u30ff\u3400-\u9fff]', geometry['text']), (ENGINE,width,height,geometry['text'])
            print(json.dumps({'browser':ENGINE,'locale':'en','viewport':[width,height],
              'scenario':'hand-result-yaku-han-fu','textCount':geometry['textCount'],
              'collisionCount':len(geometry['collisions']),'overflowCount':len(geometry['overflow']),
              'scrollable':geometry['body']['scrollHeight']>geometry['body']['clientHeight'],'result':'pass'},ensure_ascii=False),flush=True)
            page.screenshot(path=str(OUT / f'{ENGINE}-{width}x{height}-english-hand-result.png'),full_page=True)
            before_close = page.evaluate('''() => JSON.stringify({status:window.roundEndTest.controller.match.status,
              round:window.roundEndTest.controller.match.roundNumber,points:window.roundEndTest.controller.match.points,
              phase:window.roundEndTest.controller.game.phase,win:window.roundEndTest.controller.game.winResult})''')
            page.locator('#view-table').click()
            assert not page.locator('#result-dialog').is_visible()
            assert page.locator('#show-result').evaluate('(button)=>document.activeElement===button')
            after_close = page.evaluate('''() => JSON.stringify({status:window.roundEndTest.controller.match.status,
              round:window.roundEndTest.controller.match.roundNumber,points:window.roundEndTest.controller.match.points,
              phase:window.roundEndTest.controller.game.phase,win:window.roundEndTest.controller.game.winResult})''')
            assert after_close == before_close, (before_close,after_close)
            select_language('ja')
        assert not errors, errors
        reports.append({'viewport': [width, height], 'squareTable': True, 'meldLayouts': meld_cases,
            'roundVariants': variant_reports, 'nextRoundOnce': True, 'eastEndAndReset': True,
            'resultReopen': result_reopen})
        page.screenshot(path=str(OUT / f'{ENGINE}-{width}x{height}-round-end.png'), full_page=True)
        page.close()
    browser.close()

(OUT / 'round-end-ui.json').write_text(json.dumps(reports, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(f'{len(reports)} viewport suites passed: {OUT}')
