function stoneHouse(width, fixtures=[]) {
  const height=5, parts=[];
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    if (x===0 && (y===2 || y===3)) continue;
    const edge=x===0 || x===width-1 || y===0 || y===height-1;
    parts.push({x,y,layer:edge?'front':'back',item:edge?'stone':'dirt'});
  }
  for (const [i,item] of fixtures.entries())
    parts.push({x:width-1-fixtures.length+i,y:3,layer:'object',item});
  return {width,height,parts};
}

export const houseProjects=Object.freeze([
  Object.freeze({id:'watch-house',name:'Сторожевой дом',kind:'common',price:10,plan:stoneHouse(6)}),
  Object.freeze({id:'workshop-house',name:'Мастерская',kind:'rare',price:30,plan:stoneHouse(8,['workbench'])}),
  Object.freeze({id:'waypost-house',name:'Дом указателя',kind:'unique',price:0,plan:stoneHouse(10,['workbench','chest'])}),
]);
