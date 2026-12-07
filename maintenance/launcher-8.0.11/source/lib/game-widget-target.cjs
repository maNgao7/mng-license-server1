'use strict';
function targetForGame(session,game){
 if(!session||session.closed)return null;
 const shared=['vs','puanlama'].includes(game)&&['vs','puanlama'].includes(session.game);
 if(session.game!==game&&!shared)return null;
 const child=[...session.children].find(child=>child.mngWidgetGame?.game===session.game&&child.exitCode==null&&child.signalCode==null);
 return child?{port:child.mngWidgetGame.port,channel:session.tiktokUser,identity:child}:null;
}
module.exports={targetForGame};
