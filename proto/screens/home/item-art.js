// 버린 쓰레기 그림. 배출기록과 판별 중 목록의 왼쪽 칸에 쓴다.
// 기록에 저장하는 그림 이름(spr)은 우리 동네 화면도 읽으므로 바꾸지 않고, 보여 줄 때 이름으로 그림을 찾는다.
import { ITEMS } from './items.js';
import { ITEM_SPR, svg } from './sprites.js';

const O = '#2b2b3a', W = '#fffdf7';
const g = (rows, pal) => ({ rows: rows.trim().split(/\s+/), pal: { o: O, W, ...pal } });
const CUP = `............ .oooooooooo. .oWWWWWWWWo. .oooooooooo. ..oWWWWWWo.. ..oNNNNNNo.. ..oNwNNNNo.. ..oNNNNNNo.. ..oWWWWWWo.. ...oWWWWo... ...oooooo... ............`;
const ROLL = `............ .oooooooooo. oKoSSSSSSSSo oKowwwwwwwwo oKoSSSSSSSSo .oooooooooo. ..oSwSSwSSo. ..oSSwSSwSo. ..owSSwSSwo. ..oSwSSwSSo. ..oo.oo.ooo. ............`;

// 12×12칸. 키는 items.js의 품목 키와 같다
export const ART = {
  // 종이
  book: g(`............ .oooooooooo. .oBbBBBBBBo. .oBbWWWWWBo. .oBbWWWWWBo. .oBbBBBBBBo. .oBbBBBBBBo. .oBbBBBBBBo. .oooooooooo. .oWWWWWWWWo. .oooooooooo. ............`, { B: '#5aa9ff', b: '#2f86cc' }),
  papercup: g(CUP, { N: '#e0a868', w: '#f6dd9a' }),
  'papercup-coated': g(CUP, { N: '#5aa9ff', w: '#bfe6ff' }),
  flyer: g(`............ .oooooooooo. .oRRRRRRRRo. .oRwwRRwRRo. .oRRRRRRRRo. .oYYYWkkkWo. .oYYYWWWWWo. .oYYYWkkkWo. .oWWWWWWWWo. .okkkkkWkWo. .oooooooooo. ............`, { R: '#f26b6b', w: '#ffd0d0', Y: '#ffd25e', k: '#aab5c4' }),
  receipt: g(`..oooooooo.. ..oWWWWWWo.. ..oWooooWo.. ..oWWWWWWo.. ..oWkkWWko.. ..oWWWWWWo.. ..oWkkWWko.. ..oWWWWWWo.. ..oWWoooWo.. ..oWWWWWWo.. ..oWoWWoWo.. ...o.oo.o...`, { k: '#aab5c4' }),
  tissue: g(`............ ....oo..oo.. ..ooWWooWWo. .oWWWsWWWWo. .oWWssWWsWWo oWWWsWWWsWWo oWsWWWWssWo. oWssWWWsWWWo .oWsWWWWWWWo .oWWWssWWWo. ..ooWWWooo.. ....ooo.....`, { s: '#bcc8d4' }),
  // 캔·금속
  wire: g(`............ ...oooooo... ..oSSSSSSo.. .oSooooooSo. .oSo....oSo. .oSo....oSo. .oSo....oSo. .oSooooooSo. ..oSSSSSSo.. ...ooooooSo. ........oSSo .........oo.`, { S: '#aab5c4' }),
  canfood: g(`............ ............ ..oooooooo.. .oSSookSSSo. .oSSSSSSSSo. .oooooooooo. .oRRRRRRRRo. .oRYYYYYYRo. .oRYYYYYYRo. .oRRRRRRRRo. .oSSSSSSSSo. ..oooooooo..`, { S: '#c9d2de', k: '#8a96a8', R: '#ef5a4a', Y: '#ffd25e' }),
  butane: g(`....oooo.... ....oWWo.... ...oooooo... ..oSSSSSSo.. ..oooooooo.. ..oRwRRRRo.. ..oRwYYRRo.. ..oRwYYRRo.. ..oRwRRRRo.. ..oWWWWWWo.. ..oSSSSSSo.. ..oooooooo..`, { S: '#c9d2de', R: '#ef5a4a', w: '#ffb0b5', Y: '#ffd25e' }),
  foil: g(ROLL, { K: '#c98a4b', S: '#c9d2de', w: '#fff' }),
  umbrella: g(`.....oo..... ...oooooo... ..oRrRRrRo.. .oRRrRRrRRo. oRRrRRRRrRRo oRRrRRRRrRRo oooooooooooo .....oo..... .....oo..... .....oo.oo.. .....oo.oo.. ......ooo...`, { R: '#5aa9ff', r: '#2f86cc' }),
  // 유리·도자기
  glass: g(`....oooo.... ....oCCo.... ....oGGo.... ....oGGo.... ...oGGGGo... ..oGwGGGGo.. ..oGwGGGGo.. ..oWWWWWWo.. ..oWRRRRWo.. ..oWWWWWWo.. ..oGGGGGGo.. ..oooooooo..`, { C: '#c9d2de', G: '#3fae66', w: '#a3e8b7', R: '#3cbc6c' }),
  'glass-broken': g(`............ ....o....... ...oTo...o.. ...oTTo.oTo. ..oTwTo.oTo. ..oTwTTooTTo .oTTwTToTwTo .oTTTToTTwTo oTTTTooTTTTo oTTTo..oTTTo oooo....oooo ............`, { T: '#bfe6ff', w: '#fff' }),
  ceramic: g(`............ .oooooooo... .oWWWWWWo... .oUUUUUUooo. .oWWWWWWo.o. .oWUWWUWo.o. .oWWWWWWo.o. .oWUWWUWooo. .oWWWWWWo... .oUUUUUUo... ..oooooo.... ............`, { U: '#5aa9ff' }),
  // 플라스틱
  'pet-color': { rows: ITEM_SPR.pet.rows, pal: { o: O, C: '#e0525d', T: '#a5683a', w: '#e0a868', R: '#ffd25e' } },
  shampoo: g(`..ooooo..... ..oWWWWo.... ..oooWWo.... ....oWWo.... ...oooooo... ..oPPPPPPo.. ..oPwPPPPo.. ..oPwWWWPo.. ..oPwWWWPo.. ..oPPPPPPo.. ..oPPPPPPo.. ..oooooooo..`, { P: '#ff9fb0', w: '#ffd6de' }),
  toothpaste: g(`.oooooooooo. .oUUUUUUUUo. .oooooooooo. ..oWWWWWWo.. ..oWRRRRWo.. ..oWRRRRWo.. ..oWWWWWWo.. ..oWUUUUWo.. ...oWWWWo... ...oooooo... ...oRRRRo... ...oooooo...`, { U: '#9edcff', R: '#f26b6b' }),
  toy: g(`............ ............ ...ooooo.... ..oUwoUwo... ..oUUoUUo... .oooooooooo. oRRRRRRRRYYo oRRRRRRRRRRo oRooRRRRooRo ooSSooooSSoo .oSSo..oSSo. ..oo....oo..`, { U: '#9edcff', w: '#fff', R: '#f26b6b', Y: '#ffd25e', S: '#aab5c4' }),
  cd: g(`...oooooo... ..oSSSSwwo.. .oSSSSwwSSo. oVVSSSwSSSSo oVVVSooSSSSo oSSSo..oSSSo oSSSo..oSSSo oSSSSooSPPPo oSSSSwSSSPPo .oSSwwSSSSo. ..owwSSSSo.. ...oooooo...`, { S: '#c9d2de', w: '#fff', V: '#c7a6f0', P: '#ff9fb0' }),
  pillpack: g(`.oooooooooo. .oSSSSSSSSo. .oSRwSSRwSo. .oSRRSSRRSo. .oSSSSSSSSo. .oSRwSSRwSo. .oSRRSSRRSo. .oSSSSSSSSo. .oSkkSSRwSo. .oSkkSSRRSo. .oSSSSSSSSo. .oooooooooo.`, { S: '#dfe6ee', R: '#f26b6b', w: '#ffd0d0', k: '#aab5c4' }),
  // 비닐
  plasticbag: g(`..oo....oo.. .oTTo..oTTo. .oTTo..oTTo. .oTTooooTTo. .oTTTTTTTTo. .oTwTVVTTTo. .oTwVVVVTTo. .oTwVVVVTTo. .oTTTVVTTTo. .oTTTTTTTTo. .oTTTTTTTTo. ..oooooooo..`, { T: '#e2d4f7', w: '#fff', V: '#9b6bd6' }),
  bubblewrap: g(`oooooooooooo oTTTTTTTTTTo oTwUTwUTwUTo oTUUTUUTUUTo oTTTTTTTTTTo oTwUTwUTwUTo oTUUTUUTUUTo oTTTTTTTTTTo oTwUTwUTwUTo oTUUTUUTUUTo oTTTTTTTTTTo oooooooooooo`, { T: '#e6f3fb', w: '#fff', U: '#8fcdf5' }),
  parcelbag: g(`............ .oooooooooo. .oGGGGGGGGo. .oooooooooo. .oGGGGGGGGo. .oGWWWWWGGo. .oGWooWWGGo. .oGWWWWWGGo. .oGWkkkWGGo. .oGWWWWWGGo. .oGGGGGGGGo. .oooooooooo.`, { G: '#9b6bd6', k: '#aab5c4' }),
  onionnet: g(`....oRRo.... .....oo..... ....oRRo.... ..ooRrRroo.. .oRrNNrNNRo. oRNNrNNrNNRo orNNrNNrNNro oRrrRrrRrrRo oRNNrNNrNNRo orNNrNNrNNro .oRrrRrrRro. ..oooooooo..`, { R: '#e0525d', r: '#e0525d', N: '#ffc08a' }),
  wrap: g(ROLL, { K: '#ef5a4a', S: '#dff4ff', w: '#fff' }),
  glove: g(`...oo.oo.oo. ..oPPoPPoPPo ..oPPoPPoPPo ..oPPoPPoPPo oooPPoPPoPPo oPoPPPPPPPPo oPPoPPPPPPPo .oPPPPPPPPPo ..oPPPPPPPo. ...ooooooo.. ...owwwwwo.. ...ooooooo..`, { P: '#ff9fb0', w: '#ffd6de' }),
  // 스티로폼
  styrobox: g(`............ .oooooooooo. oWWWWWWWWWWo oSSSSSSSSSSo oooooooooooo .oWWWWWWWWo. .oWSWWWSWWo. .oWWWSWWWWo. .oWSWWWWSWo. .oSSSSSSSSo. .oooooooooo. ............`, { S: '#cfd8e0' }),
  'styro-dirty': g(`............ ............ oooooooooooo oWWRRWWWRWWo oWRRRRWRRRWo .oWRRWWWRWo. .oWWRWWWWWo. .oWWWWWWWWo. .oSSSSSSSSo. ..oooooooo.. ............ ............`, { S: '#cfd8e0', R: '#e5772b' }),
  fruitnet: g(`......oo.... .....oGo.... ...oooooo... ..oWYWYWYo.. .oWYWYWYWYo. .oYWYWYWYWo. .oWYWYWYWYo. .oYWYWYWYWo. .oWYWYWYWYo. ..oWYWYWYo.. ...oooooo... ............`, { G: '#46ad5e', Y: '#ffb84d' }),
  // 전용 수거함
  battery: g(`....oooo.... ....oSSo.... ..oooooooo.. ..oYYYYYYo.. ..oYYYYYYo.. ..oKKKKKKo.. ..oKKwwKKo.. ..oKwwwwKo.. ..oKKwwKKo.. ..oKKKKKKo.. ..oKKKKKKo.. ..oooooooo..`, { S: '#c9d2de', Y: '#ffd25e', K: '#4a4a5c', w: '#fff' }),
  lamp: g(`............ .....yy..... .y...yy...y. ..y......y.. ............ oooooooooooo oSoWWWWWWoSo oSoYYYYYYoSo oooooooooooo ............ ..y..yy..y.. .y...yy...y.`, { y: '#f2b632', S: '#aab5c4', Y: '#fff0b8' }),
  'lamp-broken': g(`............ ............ ......k..... oooooo..k... oSoWWo...... oSoYo..ooooo ooooo.oWWoSo ......oYYoSo .......ooooo ...k........ .....k...... ............`, { k: '#8a96a8', S: '#aab5c4', Y: '#dfe6ee' }),
  clothes: g(`............ ..ooo..ooo.. .oUUUooUUUo. oUUUUUUUUUUo oUUUUUUUUUUo oUooUUUUooUo .oooWWWWooo. ..oUUUUUUo.. ..oWWWWWWo.. ..oUUUUUUo.. ..oooooooo.. ............`, { U: '#5aa9ff' }),
  'clothes-dirty': g(`............ ..ooo..ooo.. .oUUUooUUUo. oUUUUUUNNUUo oUUNUUUUNUUo oUooUUUUooUo .oooUNNUooo. ..oUUUNUUo.. ..oUUUUUUo.. ..oUoUUoUo.. ..oo.oo.oo.. ............`, { U: '#c9c3b4', N: '#a5683a' }),
  // 음식물처럼 보이지만 일반쓰레기
  shell: g(`............ ............ ....oooo.... ..ooPoPooo.. .oPoPoPoPPo. oPPoPoPoPoPo oPPPoPoPoPPo .oPPoPoPoPo. ..oPPoPoPo.. ...oPPPPo... ....oooo.... ............`, { P: '#ffc08a' }),
  eggshell: g(`............ ....oooo.... ...oNNNNo... ..oNwNNNNo.. ..oNNooNNo.. ..ooo..ooo.. ............ .oo..oo..oo. .oNooNNooNo. .oNNNNNNNNo. ..oNNNNNNo.. ...oooooo...`, { N: '#f6d3ae', w: '#fff' }),
  seed: g(`.....ooo.... ....oGGGo... ...oGYYYGo.. ...oGYYYGo.. ..oGYYYYYGo. .oGYYNNNYYGo .oGYNwNNNYGo .oGYNNNNNYGo .oGYYNNNYYGo ..oGYYYYYGo. ...oGGGGGo.. ....ooooo...`, { G: '#46ad5e', Y: '#e8f0a0', N: '#a5683a', w: '#e0a868' }),
  onion: g(`.....oo..... .....oNo.... ....oNNo.... ...oNnnNo... ..oNnNNnNo.. .oNnNNNNnNo. .oNnNNNNnNo. .oNnNNNNnNo. .oNNnNNnNNo. ..ooNNNNoo.. ....oooo.... ...o.oo.o...`, { N: '#f7c07a', n: '#d9803f' }),
  teabag: g(`.......oooo. .......oGGo. .......oooo. ........o... ....ooooo... ....o....... ..ooooo..... .oWWWWWo.... oWWWWWWWo... oWNNNNNWo... oWNNNNNWo... ooooooooo...`, { G: '#3cbc6c', N: '#a5683a' }),
  // 큰 물건
  duvet: g(`............ ............ .oooooooooo. oPPPPPPPPPPo oPWPPWPPWPPo oooooooooooo oPPPPPPPPPPo oPPWPPWPPWPo oooooooooooo oWWWWWWWWWWo .oooooooooo. ............`, { P: '#ff9fb0' }),
  carrier: g(`....oooo.... ....o..o.... ....o..o.... .oooooooooo. .oRRrRRrRRo. .oRRrRRrRRo. .oRRrRRrRRo. .oRRrRRrRRo. .oRRrRRrRRo. .oRRrRRrRRo. .oooooooooo. ..oo....oo..`, { R: '#4cc7c7', r: '#178585' }),
  mat: g(`............ .oooooooooo. oGoGWGGWGGWo oGoGWGGWGGWo oGoGWGGWGGWo .oooooooooo. ..oGWGGWGGWo ..oGWGGWGGWo ..oGWGGWGGWo ..oGWGGWGGWo ..oooooooooo ............`, { G: '#77d695' }),
};

// 그림이 없는 쓰레기: 아직 수집한 적 없다는 뜻의 ? 상자
const UNKNOWN = g(`.oooooooooo. owwwwwwwwwYo owYYooooYYYo owYooYYooYYo owYYYYYooYYo owYYYYooYYYo owYYYooYYYYo owYYYooYYYYo owYYYYYYYYYo owYYYooYYYYo oYyyyyyyyyyo .oooooooooo.`, { Y: '#ffd25e', w: '#fff0b8', y: '#eaa91f' });

const KEYS = Object.keys(ITEMS).filter((k) => !ITEMS[k].ai);
const same = (a, b) => a.replace(/\s+/g, '') === b.replace(/\s+/g, '');
const has = (name) => !!(ART[name] ?? ITEM_SPR[name]);
// 품목이나 기록에 맞는 그림 이름. 없으면 null
export function artOf({ name, material, cat, spr }) {
  if (has(spr)) return spr;
  const key = KEYS.find((k) => same(ITEMS[k].name, name) && ITEMS[k].material === material)
    ?? KEYS.find((k) => same(ITEMS[k].name, name))
    // AI가 다르게 부른 이름: 같은 통에 버리는 품목 중에서 찾는다. 뒤에 적은 품목이 더 구체적이다
    ?? KEYS.findLast((k) => ITEMS[k].cat === cat && [...ITEMS[k].name.split('·'), ...ITEMS[k].words].some((w) => same(w, name)));
  const art = key && (ITEMS[key].spr ?? key);
  return has(art) ? art : null;
}
export function thumbOf(x) {
  const art = artOf(x), a = ART[art] ?? ITEM_SPR[art] ?? UNKNOWN;
  return `<span class="spr item${a === UNKNOWN ? ' unknown' : ''}">${svg(a.rows, a.pal)}</span>`;
}
