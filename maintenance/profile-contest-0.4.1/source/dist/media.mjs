export const WINNER_AUDIO_ID='ee41fae8-7fab-48d1-94f2-31b3d1643d15';
export const winnerAudioURL=()=>new URL('./tikmng/media/file/'+WINNER_AUDIO_ID,(typeof document==='undefined'?location.href:document.baseURI)).href;
