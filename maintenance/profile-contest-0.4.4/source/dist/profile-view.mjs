import {renderBoard,clock} from './view.mjs';

// Both the copy-card preview and the actual profiles URL use this exact layout.
export function renderProfileView(board,clockElement,state,profiles){
  renderBoard(board,state,profiles,null,{profileOnly:true});
  const cards=[...board.querySelectorAll(':scope>[data-contestant]')],count=cards.length,middle=Math.ceil(count/2);
  board.dataset.profileCount=String(count);
  board.style.gridTemplateColumns=count===2?'minmax(0,1fr) clamp(36px,6cqw,56px) minmax(0,1fr)':`repeat(${Math.max(1,count)},minmax(0,1fr))`;
  cards.forEach((card,i)=>{card.style.gridColumn=String(count===2?i*2+1:i+1);card.style.gridRow=count===2?'1':'2';});
  board.append(clockElement);clockElement.style.gridColumn=count===4?'1 / -1':String(count===3?3:count===2?2:1);clockElement.style.gridRow='1';
  clockElement.querySelector('strong').textContent=clock(state);
}
