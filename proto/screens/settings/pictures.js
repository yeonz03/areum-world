// [설정] 프로필 그림 16개. 성별을 묻지 않고 앱 캐릭터와 사람 중에서 고른다 (2026-12-23 결정). 처음 그림은 지구
import { logo, bin, svg } from '../home/sprites.js';

// 사람 8명 (12×12). h 머리 · s 피부 · o 눈 · m 입 · g 옷 · c·d 모자 · w·L 안경. long은 발표자료 '김하윤' 페르소나
const P = (label, rows, pal) => ({ label, rows, pal: { o: '#2b2b3a', w: '#2b2b3a', m: '#f26b6b', s: '#ffd9b3', ...pal } });
export const PEOPLE = {
  long: P('긴 머리', ['...hhhhhh...', '..hhhhhhhh..', '.hhhhhhhhhh.', '.hhsssssshh.', '.hssssssssh.', '.hsossssosh.', '.hssssssssh.', '.hsssmmsssh.', '.hhsssssshh.', '.hh.gggg.hh.', '.hhgggggghh.', '..gggggggg..'], { h: '#3a2a22', g: '#3cbc6c' }),
  short: P('짧은 머리', ['............', '...hhhhhh...', '..hhhhhhhh..', '..hhhhhhhh..', '..hhhhshhh..', '..hsssssss..', '..ssosssos..', '..ssssssss..', '..sssmmsss..', '...ssssss...', '..gggggggg..', '.gggggggggg.'], { h: '#2b2b3a', g: '#5aa9ff' }),
  curly: P('곱슬머리', ['...hh.hh.h..', '..hhhhhhhhh.', '.hhhhhhhhhhh', 'hhhhhhhhhhh.', '.hhsssssshhh', 'hhsossssoshh', '.hsssssssshh', 'hhsssmmsssh.', '.hhsssssshhh', '..h.ssss.h..', '..gggggggg..', '.gggggggggg.'], { h: '#7a4a2b', g: '#ffd25e', s: '#eab98a' }),
  bun: P('묶은 머리', ['....hhhh....', '....hhhh....', '...hhhhhh...', '..hhhhhhhh..', '..hhhsshhh..', '..hssssssh..', '..sossssos..', '..ssssssss..', '..sssmmsss..', '...ssssss...', '..gggggggg..', '.gggggggggg.'], { h: '#a8562e', g: '#f26b6b', m: '#c94f4f' }),
  cap: P('모자', ['............', '...cccccc...', '..cccccccc..', '..cccccccc..', '.dddddddddd.', '..hssssssh..', '..sossssos..', '..ssssssss..', '..sssmmsss..', '...ssssss...', '..gggggggg..', '.gggggggggg.'], { c: '#3cbc6c', d: '#23854a', h: '#3a2a22', g: '#9b7be0', s: '#c98d5e' }),
  glasses: P('안경', ['............', '...hhhhhh...', '..hhhhhhhh..', '..hhhhhhhh..', '..hssssssh..', '.wwwwsswwww.', '.wLowwwwoLw.', '.wwwwsswwww.', '..sssmmsss..', '...ssssss...', '..gggggggg..', '.gggggggggg.'], { h: '#5b3a29', g: '#ff9f5a', L: '#fff', w: '#d2691e' }),
  bob: P('단발머리', ['............', '...hhhhhh...', '..hhhhhhhh..', '.hhhhhhhhhh.', '.hhhhhhhhhh.', '.hhsssssshh.', '.hsossssosh.', '.hssssssssh.', '.hhssmmsshh.', '..h.ssss.h..', '..gggggggg..', '.gggggggggg.'], { h: '#e0913d', g: '#5ec4c0' }),
  silver: P('흰머리', ['............', '...hhhhhh...', '..hhhhhhhh..', '.hhhsssshhh.', '.hhsssssshh.', '..ssssssss..', '..sossssos..', '..ssssssss..', '..ssmmmmss..', '...ssssss...', '..gggggggg..', '.gggggggggg.'], { h: '#c9c6d4', g: '#6e6a80' }),
};
const FRIENDS = { vinyl: '비닐류', pet: '투명 페트병', plastic: '플라스틱류', paper: '종이류', carton: '종이팩', can: '캔·유리병', general: '일반쓰레기' }; // 홈의 쓰레기통 친구

export const PICTURES = [
  { id: 'earth', label: '지구', art: logo },
  ...Object.entries(FRIENDS).map(([id, name]) => ({ id, label: `${name} 친구`, art: () => bin(id) })),
  ...Object.entries(PEOPLE).map(([id, { label, rows, pal }]) => ({ id, label, art: () => svg(rows, pal) })),
];

// 고른 그림은 이 기기에만 저장한다. 별명(aw.profile)과 섞지 않는다: 홈 인트로가 aw.profile이 있으면 별명을 적은 사람으로 본다
export const PICTURE_KEY = 'aw.picture';
export const readPicture = (storage = localStorage) => PICTURES.find((p) => p.id === storage.getItem(PICTURE_KEY)) ?? PICTURES[0];
export const writePicture = (storage, id) => storage.setItem(PICTURE_KEY, id);
