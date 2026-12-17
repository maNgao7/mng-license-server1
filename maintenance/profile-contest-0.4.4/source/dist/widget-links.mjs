export function widgetLink(base,room,view) {
  const url=new URL(base);url.searchParams.set('room',room);
  if(view)url.searchParams.set('view',view);else url.searchParams.delete('view');
  return url.href;
}
