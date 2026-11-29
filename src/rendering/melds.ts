import { t } from '../i18n/index.ts';
import type { GameState, PlayerState } from '../model/game.ts';
import { createTileElement, tileLabel } from './tile-svg.ts';
const defaultSeatNames=()=>[t('player.self'),'CPU1','CPU2','CPU3'];
export function renderMelds(container: HTMLElement, player: PlayerState, game?: GameState, seatNames: readonly string[] = defaultSeatNames()): void {
  container.setAttribute('aria-label', t('accessibility.openMelds', { name: seatNames[player.id] }));
  container.replaceChildren(...(player.melds ?? []).map((meld, index) => {
    const group=document.createElement('div');group.className='open-meld';group.setAttribute('role','group');
    const direction=(meld.fromPlayerId-player.id+4)%4;
    group.dataset.fromDirection=String(direction);
    group.setAttribute('aria-label',meld.type === 'ankan' ? t('action.ankan') : t('accessibility.meldFrom', { meld: ({pon:t('action.pon'),chi:t('action.chi'),daiminkan:t('action.daiminkan'),kakan:t('action.kakan')})[meld.type], name: seatNames[meld.fromPlayerId] }));
    // Source-relative called tile position: shimocha right, toimen middle, kamicha left.
    group.dataset.meldType=meld.type;
    if(meld.type==='ankan') {
      const concealedTiles=[...meld.tiles];
      const red=concealedTiles.findIndex(t=>t.tile.isRed);
      if(red!==-1) [concealedTiles[1],concealedTiles[red]]=[concealedTiles[red],concealedTiles[1]];
      concealedTiles.forEach((physical,index)=>{
        const item=document.createElement('span');
        if(index===0 || index===3) {item.className='concealed-kan-back';item.setAttribute('aria-label',t('accessibility.tileBack'));}
        else {item.dataset.tileId=physical.id;item.append(createTileElement(physical.tile));}
        group.append(item);
      });return group;
    }
    const own=meld.tiles.filter(t=>t.id!==meld.calledTileId && (meld.type!=='kakan' || t.id!==meld.addedTileId));
    const called=meld.tiles.find(t=>t.id===meld.calledTileId)!;
    const arranged=[...own];
    const calledIndex = meld.type==='chi' ? meld.tiles.findIndex(t=>t.id===called.id) : direction===3?0:direction===2?1:own.length;
    // Sequence tiles arrive in numeric order from GameState; preserve it.
    arranged.splice(calledIndex,0,called);
    const addedKan=meld.type==='kakan'?meld.tiles.find(t=>t.id===meld.addedTileId):null;
    let calledItem: HTMLElement | null=null;
    for(const physical of arranged) {
      const item=document.createElement('span');item.dataset.tileId=physical.id;
      item.className=physical.id===meld.calledTileId?'called-tile':'';
      item.append(createTileElement(physical.tile));
      if(physical.id===meld.calledTileId) {
        calledItem=item;
        if(addedKan) {
          const added=document.createElement('span');added.dataset.tileId=addedKan.id;added.className='added-kan-tile';
          added.append(createTileElement(addedKan.tile));item.append(added);
        }
      }
      group.append(item);
    }
    const pending = game?.phase === 'awaiting-ron' && game.ronWindow?.kind === 'kakan'
      ? game.ronWindow.kan : null;
    if (meld.type === 'pon' && pending?.playerId === player.id && pending.meldIndex === index) {
      group.dataset.kanPending = 'true';
      const preview = document.createElement('span');
      preview.setAttribute('role', 'img');
      preview.className = 'added-kan-tile pending-kan-tile';
      // Preview only: never expose a concealed physical ID or mutate the meld.
      preview.setAttribute('aria-label', t('accessibility.kanPreview', { tile: tileLabel(pending.tile.tile) }));
      const svg = createTileElement(pending.tile.tile);
      svg.setAttribute('aria-hidden', 'true');
      preview.append(svg);
      calledItem!.append(preview);
      group.append(previewText('small', t('game.kanPreview')));
    }
    return group;
  }));
}

function previewText(tag: string, value: string): HTMLElement {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}
