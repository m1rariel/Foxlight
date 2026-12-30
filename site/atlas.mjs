import {createGame} from '../game/world.js';
import {GENERATOR_VERSION} from '../game/generator.js';
import {title,gateId,gateLabel} from '../game/gates.js';
import {CELL} from '../game/grid.js';
import {BEACON,ground} from '../game/valley.js';
import {treasureSites} from '../game/treasure-sites.js';
import {miniNames} from '../game/regalia-table.js';
import {names} from '../game/biomes.js';
import {treasureRoll} from '../game/treasure.js';
import {treasureById} from '../game/treasure-table.js';
import {secondPrize} from '../game/victory-loot.js';
import {regaliaBySource} from '../game/regalia-table.js';

export function locate(seed,size){
  const g=createGame(undefined,'fox',{seed,size,generatorVersion:GENERATOR_VERSION});
  function point(p,name,kind,link,hint){
    const dx=Math.round((p.x-g.h.x)/CELL),dy=Math.round((p.y-g.h.y)/CELL);
    const row=regaliaBySource[link];
    const loot=row?[row.guaranteed,secondPrize(seed,row)].map(item=>({item,count:1})):
      link.startsWith('chest-')?treasureRoll(seed,treasureById[link.slice(6)]):[];
    return {name,kind,link,hint,dx,dy,zone:names[g.map.biomeAt(p.x,p.y)],loot};
  }
  return [
    point({x:BEACON,y:ground(BEACON)},'Первый маяк','Маяк','first','Урожай, камень, дерево и искра'),
    point(g.greenPortal,'Каменная пещера','Порталы','chest-green','Зелёный · без ключа'),
    ...g.gates.map(p=>point(p,title(p),'Порталы',p.biome?'boss-'+p.biome:'chest-'+gateId(p),gateLabel(g,p))),
    ...g.miniSites.map(p=>point(p,miniNames[p.biome],'Мини-боссы','mini-'+p.biome,'Знак вызова')),
    ...treasureSites(g).map(p=>point(p,'Сундук · '+names[p.id],'Сундуки','chest-'+p.id,'Сундук биома'))
  ];
}
