// A real Dig 10 sequence. Three drops uncover the blocked sixth column.
// The eighth move clears two aligned gray rows at once.
const {Match}=require('../../src/modules/logic/Match.ts');
module.exports=function dig(steps=18){
  const match=new Match('dig',42);
  const turns=[
    'hold move_right move_right','rotate move_to_left',
    'hold move_to_right rotate_ccw','move_to_left rotate','rotate_ccw move_to_right',
    'hold soft_drop move_to_left','hold move_left rotate','move_right rotate_ccw',
    'move_right','move_to_left','move_right move_right rotate','hold move_left rotate_ccw',
    'hold soft_drop move_left rotate','move_to_right rotate','hold rotate','hold rotate_ccw',
    'hold move_to_right','soft_drop rotate',
  ];
  for(const turn of turns.slice(0,steps)){
    for(const cmd of [...turn.split(' '),'hard_drop']){
      match.time+=60;
      if(match.act(0,cmd,'player')==='stale')throw new Error('Invalid digging fixture');
    }
  }
  return match;
};
